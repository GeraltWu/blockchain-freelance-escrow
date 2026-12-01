import re

ADDRESS_RE = re.compile(r'^0x[0-9a-fA-F]{40}$')

def is_valid_address(value):
    return isinstance(value, str) and bool(ADDRESS_RE.match(value))
