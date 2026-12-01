import hashlib
import hmac
import secrets


def hash_password(password):
    salt = secrets.token_hex(16)
    return salt + ":" + derive(password, salt)


def derive(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600_000).hex()


def verify_password(password, encoded):
    salt, expected = encoded.split(":")
    return hmac.compare_digest(derive(password, salt), expected)


def session_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()
