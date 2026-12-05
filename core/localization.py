import re
from typing import Literal


type Locale = Literal["zh-CN", "en-US"]
DEFAULT_LOCALE: Locale = "zh-CN"
ENGLISH_LOCALE: Locale = "en-US"

_LANGUAGE_RANGE = re.compile(
    r"([a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)"
    r"(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?",
    re.ASCII | re.IGNORECASE,
)
_ENGLISH_TAG = re.compile(r"en(?:-[a-z0-9]{1,8})*", re.ASCII)


def supported_locale(value: str | None) -> Locale | None:
    if not isinstance(value, str):
        return None
    value = value.strip().lower()
    if value in {"zh", "zh-cn", "zh-hans", "zh-hans-cn", "zh-sg"}:
        return DEFAULT_LOCALE
    if _ENGLISH_TAG.fullmatch(value):
        return ENGLISH_LOCALE
    return None


def resolve_locale(
    accept_language: str | None,
    *,
    explicit: str | None = None,
    default: Locale = DEFAULT_LOCALE,
) -> Locale:
    if locale := supported_locale(explicit):
        return locale

    preferences: dict[Locale | None, tuple[int, float, int]] = {}
    for index, item in enumerate((accept_language or "").split(",")):
        match = _LANGUAGE_RANGE.fullmatch(item.strip())
        if match is None:
            continue
        language, weight = match.groups()
        locale = supported_locale(language)
        if locale is None and language != "*":
            continue
        exact = int(locale is not None and language.lower() == locale.lower())
        preference = (exact, float(weight) if weight is not None else 1.0, -index)
        if preference > preferences.get(locale, (-1, 0.0, 0)):
            preferences[locale] = preference

    wildcard = preferences.get(None, (0, 0.0, 0))
    other = ENGLISH_LOCALE if default == DEFAULT_LOCALE else DEFAULT_LOCALE
    supported = (default, other)
    selected = max(supported, key=lambda locale: preferences.get(locale, wildcard)[1:])
    return selected if preferences.get(selected, wildcard)[1] > 0 else default
