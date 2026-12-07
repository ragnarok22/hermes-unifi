import json

import pytest

from unifi.config import Settings, canonical_uuid
from unifi.exceptions import UniFiError

SITE = "11111111-1111-4111-8111-111111111111"
KEY = "fake-test-key"


def test_environment_precedence_and_secret():
    settings = Settings.load(
        {"host": "https://unused.example.invalid", "timeout": 8, "api_key": "wrong"},
        {
            "UNIFI_HOST": "https://unifi.example.invalid/",
            "UNIFI_API_KEY": KEY,
            "UNIFI_SITE_ID": SITE,
            "UNIFI_TIMEOUT": "3",
        },
    )
    assert settings.host == "https://unifi.example.invalid"
    assert settings.site_id == SITE
    assert settings.timeout == 3
    assert settings.verify_ssl
    assert not settings.include_addresses
    assert settings.prefix == "/proxy/network/integration/v1/"
    assert KEY not in repr(settings)
    assert KEY not in settings.model_dump_json()


@pytest.mark.parametrize(
    "host",
    [
        "http://example.invalid",
        "https://api.ui.com",
        "https://unifi.ui.com",
        "https://user:password@example.invalid",
        "https://example.invalid/admin",
        "https://example.invalid?x=1",
        "https://example.invalid#fragment",
        "https://example.invalid:bad",
        "https://example.invalid\\@evil.invalid",
        "https://example.invalid/%2f",
        "https://",
        "https://example.invalid\n",
    ],
)
def test_invalid_origins(host):
    with pytest.raises(UniFiError) as exc:
        Settings.load(environ={"UNIFI_HOST": host, "UNIFI_API_KEY": KEY})
    assert exc.value.code == "configuration"
    assert KEY not in json.dumps(exc.value.as_dict())


@pytest.mark.parametrize("key", ["", "secret\nheader", "secret with spaces", "á"])
def test_bad_keys(key):
    with pytest.raises(UniFiError, match="Invalid or missing"):
        Settings.load(environ={"UNIFI_HOST": "https://example.invalid", "UNIFI_API_KEY": key})


@pytest.mark.parametrize("identifier", ["../sites", "a" * 36, "https://evil.invalid", ""])
def test_invalid_uuid(identifier):
    with pytest.raises(UniFiError, match="UUID"):
        canonical_uuid(identifier)


def test_config_site_and_ca_validation():
    env = {"UNIFI_HOST": "https://example.invalid", "UNIFI_API_KEY": KEY}
    with pytest.raises(UniFiError):
        Settings.load(environ={**env, "UNIFI_SITE_ID": "default"})
    settings = Settings.load(environ={**env, "UNIFI_CA_BUNDLE": "/nonexistent/ca.pem"})
    with pytest.raises(UniFiError, match="CA bundle"):
        settings.ssl_context()
    settings = Settings.load(
        environ={**env, "UNIFI_VERIFY_SSL": "false", "UNIFI_CA_BUNDLE": "/fake"}
    )
    with pytest.raises(UniFiError, match="Do not combine"):
        settings.ssl_context()


def test_standalone_and_options():
    settings = Settings.load(
        environ={
            "UNIFI_HOST": "https://example.invalid:8443",
            "UNIFI_API_KEY": KEY,
            "UNIFI_API_MODE": "standalone",
            "UNIFI_INCLUDE_ADDRESSES": "true",
            "UNIFI_VERIFY_SSL": "false",
        }
    )
    assert settings.prefix == "/integration/v1/"
    assert settings.include_addresses
    assert settings.ssl_context() is False


def test_settings_never_use_ambient_or_yaml_credentials(monkeypatch):
    monkeypatch.setenv("UNIFI_HOST", "https://ambient.example.invalid")
    monkeypatch.setenv("UNIFI_API_KEY", KEY)
    with pytest.raises(UniFiError, match="active profile"):
        Settings.load({"host": "https://yaml.example.invalid", "api_key": KEY})
    with pytest.raises(UniFiError, match="active profile"):
        Settings.load({"host": "https://yaml.example.invalid"}, {"UNIFI_API_KEY": KEY})
