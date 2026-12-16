"""A fictional case with two break dates and no quoted exit fee."""

from pathlib import Path
from tools.fixture import make


def build():
    return make(
        [
            ("Willow Studio", "Ash Works"),
            (
                "Break Date: 31 March 2028.",
                "Break Dates: 31 March 2028 and 31 March 2029.",
            ),
            ("on the Break Date by giving", "on either Break Date by giving"),
            ("07    One-off sum", "07    Handback"),
            (
                "The break payment is £82,500 excluding VAT. The Tenant must pay this\namount to the Landlord by the Break Date.",
                "The Tenant must ensure that no subleases remain in force on the Break Date.\nThe deposit is dealt with separately.",
            ),
        ]
    )


if __name__ == "__main__":
    Path("docs/options.pdf").write_bytes(build())
