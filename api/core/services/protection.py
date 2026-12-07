"""Protection Service.

Creates the protected version of a submission that reviewers see. It looks the same
to a person, but copying it does not give back the original text:

"""

HOMOGLYPHS = {
    "a": "\u0430", "c": "\u0441", "e": "\u0435", "i": "\u0456", "o": "\u043e",
    "p": "\u0440", "x": "\u0445", "y": "\u0443",
    "A": "\u0410", "B": "\u0412", "C": "\u0421", "E": "\u0415", "H": "\u041d",
    "K": "\u041a", "M": "\u041c", "O": "\u041e", "P": "\u0420", "T": "\u0422", "X": "\u0425",
}
ZERO_WIDTH = "\u200b"


def protect_text(text: str) -> str:
    out_lines = []
    for line in text.splitlines():
        chars = []
        for ch in line:
            chars.append(HOMOGLYPHS.get(ch, ch))
            if not ch.isspace():
                chars.append(ZERO_WIDTH)
        out_lines.append("".join(chars))
    return "\n".join(out_lines)


def unprotect_text(text: str) -> str:
    """Reverse of protect_text (used in tests to show nothing is lost)."""
    reverse = {v: k for k, v in HOMOGLYPHS.items()}
    return "".join(reverse.get(ch, ch) for ch in text.replace(ZERO_WIDTH, ""))