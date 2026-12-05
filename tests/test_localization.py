import unittest

from starlette.requests import HTTPConnection

from apps.api.localization import request_locale
from core.localization import resolve_locale
from core.localized_messages import localize_message


class LocaleNegotiationTests(unittest.TestCase):
    def test_quality_values_aliases_and_fallback(self):
        for header, expected in [
            (None, "zh-CN"),
            ("ja-JP, zh-TW", "zh-CN"),
            ("zh-Hans;q=0.9, en-GB;q=0.6", "zh-CN"),
            ("zh;q=0.3, en-GB;q=0.9", "en-US"),
            ("zh;q=invalid, en-US;q=0.01", "en-US"),
            ("en;q=2, en-US;q=0.1234, fr", "zh-CN"),
            ("en-US;q=0, en;q=1, zh-CN;q=0.4", "zh-CN"),
            ("zh-CN;q=0, *;q=0.6", "en-US"),
            ("en-US, zh-CN", "en-US"),
        ]:
            with self.subTest(header=header):
                self.assertEqual(resolve_locale(header), expected)

    def test_explicit_request_context_precedes_joined_header_values(self):
        scope = {
            "type": "http",
            "headers": [(b"accept-language", b"zh-CN;q=0.3"), (b"accept-language", b"en-US;q=0.8")],
            "state": {},
        }
        connection = HTTPConnection(scope)
        self.assertEqual(request_locale(connection), "en-US")
        connection.state.locale = "zh-CN"
        self.assertEqual(request_locale(connection), "zh-CN")
        connection.state.locale = "en-"
        self.assertEqual(request_locale(connection), "en-US")

    def test_dynamic_message_preserves_reference_and_fallback_logs_only_code(self):
        detail = "Include at least one question for each dimension. Missing: INVENTORY, POS."
        self.assertEqual(
            localize_message("zh-CN", detail, code="http_error"),
            "每个维度须包含至少一个问题。缺少的维度为 INVENTORY, POS。",
        )
        self.assertEqual(localize_message("en-US", detail, code="http_error"), detail)
        with self.assertLogs("core.localized_messages", "WARNING") as diagnostic:
            message = localize_message("zh-CN", "Synthetic private string", code="http_error")
        self.assertEqual(message, "无法处理该请求。")
        self.assertIn("http_error", diagnostic.output[0])
        self.assertNotIn("Synthetic private string", diagnostic.output[0])
