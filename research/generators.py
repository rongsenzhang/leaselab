"""CPU-only neural models for a fixed four-step gap at one site.

x is observed context. y is a four-vector of standardised residuals relative
to interpolation. The caller supplies training targets only. Both samplers
return the same shape [draw, held-out day, missing slot].
"""
import math

import torch
from torch import nn
from torch.nn import functional as F


def mlp(inputs, outputs):
    return nn.Sequential(
        nn.Linear(inputs, 64), nn.SiLU(),
        nn.Linear(64, 64), nn.SiLU(), nn.Linear(64, outputs),
    )


def cgan(x, y, held, *, draws=21, updates=1200, batch=96):
    """Conditional GAN. The critic sees context with either a real or generated y."""
    width = y.size(1)
    generator = mlp(x.size(1) + width, width)
    critic = mlp(x.size(1) + width, 1)
    opt_g = torch.optim.Adam(generator.parameters(), lr=0.001, betas=(0.5, 0.99))
    opt_d = torch.optim.Adam(critic.parameters(), lr=0.001, betas=(0.5, 0.99))

    def generate(context):
        noise = torch.randn(len(context), width)
        return generator(torch.cat([context, noise], dim=1))

    for _ in range(updates):
        idx = torch.randint(len(x), (batch,))
        context, real = x[idx], y[idx]
        fake = generate(context)
        # Non-saturating logistic losses. D should increase real logits
        # and decrease fake logits. Detach the generated values for D.
        real_logit = critic(torch.cat([context, real], dim=1))
        fake_logit = critic(torch.cat([context, fake.detach()], dim=1))
        d_loss = F.softplus(-real_logit).mean() + F.softplus(fake_logit).mean()
        opt_d.zero_grad()
        d_loss.backward()
        opt_d.step()

        critic.requires_grad_(False)
        fake_logit = critic(torch.cat([context, fake], dim=1))
        g_loss = F.softplus(-fake_logit).mean() + 2 * F.l1_loss(fake, real)
        opt_g.zero_grad()
        g_loss.backward()
        opt_g.step()
        critic.requires_grad_(True)

    with torch.no_grad():
        return generate(held.repeat(draws, 1)).reshape(draws, len(held), width)


def cosine_schedule(steps):
    """Cosine cumulative noise schedule, indexed from first to last noisy step."""
    s = 0.008
    angle = (torch.linspace(0, 1, steps + 1) + s) / (1 + s) * math.pi / 2
    power = angle.cos().square()
    beta = (1 - power[1:] / power[:-1]).clamp(1e-5, 0.999)
    alpha = 1 - beta
    cumulative = alpha.cumprod(dim=0)
    previous = torch.cat([torch.ones(1), cumulative[:-1]])
    posterior_var = beta * (1 - previous) / (1 - cumulative)
    return beta, alpha, cumulative, previous, posterior_var


def ddpm(x, y, held, *, draws=21, updates=2000, batch=96, steps=32):
    """Conditional diffusion. Noise is applied only to missing-slot residuals."""
    width = y.size(1)
    beta, alpha, cumulative, previous, posterior_var = cosine_schedule(steps)
    step_code = torch.eye(steps)
    predict_noise = mlp(x.size(1) + width + steps, width)
    opt = torch.optim.Adam(predict_noise.parameters(), lr=0.002)
    for _ in range(updates):
        idx = torch.randint(len(x), (batch,))
        t = torch.randint(steps, (batch,))
        signal = cumulative[t, None]
        noise = torch.randn(batch, width)
        noisy = signal.sqrt() * y[idx] + (1 - signal).sqrt() * noise
        prediction = predict_noise(torch.cat([x[idx], noisy, step_code[t]], dim=1))
        loss = F.mse_loss(prediction, noise)
        opt.zero_grad()
        loss.backward()
        opt.step()

    with torch.no_grad():
        context = held.repeat(draws, 1)
        state = torch.randn(len(context), width)
        for t in reversed(range(steps)):
            code = step_code[t].expand(len(state), -1)
            noise = predict_noise(torch.cat([context, state, code], dim=1))
            clean = (state - (1 - cumulative[t]).sqrt() * noise) / cumulative[t].sqrt()
            # Stabilise small-network predictions near the pure-noise end.
            clean = clean.clamp(-4, 4)
            mean = (previous[t].sqrt() * beta[t] * clean
                    + alpha[t].sqrt() * (1 - previous[t]) * state) / (1 - cumulative[t])
            state = mean if t == 0 else mean + posterior_var[t].sqrt() * torch.randn_like(state)
        return state.reshape(draws, len(held), width)
