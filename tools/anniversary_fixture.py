"""A synthetic case with competing lease, term and rent dates."""

from pathlib import Path
from tools.fixture import make


def build():
    return make(
        [
            ("Willow Studio", "Aster Studio"),
            (
                "The Term starts on 1 April 2025 and expires on 31 March 2031.\nBreak Date: 31 March 2028.",
                "Date of this Lease: 12 February 2025. Term start date: 1 April 2025.\nBreak Date: the third anniversary of the Term Start Date.",
            ),
            (
                "The deposit is held separately from rent.",
                "Rent commencement date: 1 July 2025.",
            ),
            ("07    One-off sum", "07    Return of the premises"),
            (
                "The break payment is £82,500 excluding VAT. The Tenant must pay this\namount to the Landlord by the Break Date.",
                "The Tenant must ensure no subleases remain in force on the Break Date.\nThe deposit is dealt with separately.",
            ),
        ]
    )


if __name__ == "__main__":
    Path("docs/anniversary.pdf").write_bytes(build())
