from starlette.requests import HTTPConnection

from core.localization import DEFAULT_LOCALE, Locale, resolve_locale


def request_locale(request: HTTPConnection, *, default: Locale = DEFAULT_LOCALE) -> Locale:
    return resolve_locale(
        ",".join(request.headers.getlist("accept-language")),
        explicit=getattr(request.state, "locale", None),
        default=default,
    )
