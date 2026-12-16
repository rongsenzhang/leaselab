"""Synthetic contrastive exercise, with template-disjoint validation and test sets."""

import json
import random
import re
import subprocess
import sys
from engine.expert import HOME, BASE, FIELDS, messages, run

DATA = HOME / "synthetic"


def examples(split, count):
    rng = random.Random(9021 + split)
    for n in range(count):
        role = rng.choice(["tenant", "landlord"])
        other = "tenant" if role == "landlord" else "landlord"
        months = rng.choice([3, 6, 9, 12, 18])
        amount = rng.randrange(20000, 300000)
        date = f"{rng.randrange(1,29)} June {rng.randrange(2020,2039)}"
        rights = [
            (
                f"The {role} may determine this lease on the Break Date.",
                f"The {other} may end the term on the Break Date.",
            ),
            (
                f"The {role} has the option to terminate on the Break Date.",
                f"If there is a breach of covenant the {role} may terminate.",
            ),
            (
                f"At the election of the {role}, the term ends on the contractual break day.",
                f"The {other} has a separate right to exercise the break.",
            ),
        ]
        notices = [
            (
                f"The {role} must give at least {months} months written notice to break.",
                f"The {other} gives three months notice.",
            ),
            (
                f"Exercise requires {months} months prior notice from the {role}.",
                "Repairs require four weeks notice.",
            ),
            (
                f"Service by the {role} must precede the option date by {months} calendar months.",
                f"The {other} shall give twelve months notice of exercise.",
            ),
        ]
        times = [
            (f"Break Date means {date}.", "The Term ends on 3 March 2041."),
            (
                f"The only date for the early termination option is {date}.",
                "The rent review date is 19 July 2027.",
            ),
            (
                f"The day appointed for the break is {date}.",
                "Date of commencement is 21 October 2021.",
            ),
        ]
        money = [
            (
                f"Break payment of £{amount:,} is payable.",
                "The rent deposit is £34,000.",
            ),
            (f"Exercising the option costs GBP {amount}.", "Annual rent is £135,000."),
            (
                f"On exercise only, a premium of £{amount:,} is due.",
                "The lease premium on entry is £92,000.",
            ),
        ]
        conditions = [
            (
                "The premises must be returned vacant on the Break Date.",
                "No animals are allowed.",
            ),
            (
                "The right to terminate depends on rent having been paid.",
                "Keep the roof in repair throughout the term.",
            ),
            (
                "This option lapses unless every sublease is surrendered.",
                "The common areas are for shared access.",
            ),
        ]
        pairs = [p[split] for p in (rights, notices, times, money, conditions)]
        allrows = []
        for f, (good, bad) in zip(FIELDS, pairs):
            valid = rng.random() < 0.79
            if valid:
                allrows.append((f, good, True))
            if not valid or rng.random() < 0.62:
                allrows.append((f, bad, False))
        rng.shuffle(allrows)
        ans = {k: 0 for k in FIELDS}
        rows = []
        for i, (f, q, ok) in enumerate(allrows, 1):
            if ok:
                ans[f] = i
            rows.append(dict(field=f, id=i, quote=q))
        yield rows, role, ans


def data():
    DATA.mkdir(exist_ok=True, parents=True)
    for i, (name, size) in enumerate([("train", 480), ("valid", 64), ("test", 60)]):
        with (DATA / (name + ".jsonl")).open("w") as out:
            for rows, role, ans in examples(i, size):
                obj = dict(
                    messages=messages(rows, role)
                    + [
                        dict(
                            role="assistant",
                            content=json.dumps(ans, separators=(",", ":")),
                        )
                    ]
                )
                print(json.dumps(obj), file=out)


def train():
    data()
    results = {}
    for label, rate in [("fast", "0.0001"), ("slow", "0.00003")]:
        log = HOME / (label + ".log")
        if (
            (HOME / label / "adapters.safetensors").is_file()
            and (HOME / label / "0000080_adapters.safetensors").is_file()
            and log.is_file()
            and "0000080_adapters.safetensors" in log.read_text()[-700:]
        ):
            print("Reusing completed run", label)
        else:
            with log.open("w") as f:
                subprocess.run(
                    [
                        sys.executable,
                        "-u",
                        "-m",
                        "mlx_lm",
                        "lora",
                        "--model",
                        str(BASE),
                        "--data",
                        str(DATA),
                        "--mask-prompt",
                        "--train",
                        "--num-layers",
                        "6",
                        "--batch-size",
                        "4",
                        "--iters",
                        "80",
                        "--learning-rate",
                        rate,
                        "--adapter-path",
                        str(HOME / label),
                        "--val-batches",
                        "8",
                        "--steps-per-eval",
                        "40",
                        "--steps-per-report",
                        "10",
                        "--save-every",
                        "80",
                        "--max-seq-length",
                        "512",
                        "--seed",
                        "131",
                    ],
                    stdout=f,
                    stderr=subprocess.STDOUT,
                    check=True,
                )
        cleaned = re.sub(r"\x1b\[[0-9;]*m", "", log.read_text())
        results[label] = float(re.findall(r"(?:Val loss|val)\s+([\d.]+)", cleaned)[-1])
        print(label, results[label], flush=True)
    best = min(results, key=results.get)
    (HOME / "selected.json").write_text(json.dumps(dict(adapter=best, loss=results)))


def score(kind):
    total = exact = bad = fp = miss = 0
    for rows, role, expected in examples(2, 60):
        try:
            pred = json.loads(run(rows, role, kind)["raw"])
        except (ValueError, TypeError):
            bad += 1
            pred = {}
        total += sum(expected[k] == pred.get(k) for k in FIELDS)
        fp += sum(bool(pred.get(k)) and expected[k] != pred[k] for k in FIELDS)
        miss += sum(bool(expected[k]) and not pred.get(k) for k in FIELDS)
        exact += int(expected == pred)
    rec = dict(
        model=kind,
        correct_ids=total,
        total_ids=300,
        exact_sets=exact,
        total_sets=60,
        wrong_nonzero=fp,
        misses=miss,
        invalid=bad,
    )
    (HOME / (kind + "-test.json")).write_text(json.dumps(rec))
    print(rec, flush=True)


if __name__ == "__main__":
    if len(sys.argv) == 1:
        train()
    else:
        for arg in sys.argv[1:]:
            score(arg)
