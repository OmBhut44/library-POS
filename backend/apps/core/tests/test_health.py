from unittest.mock import patch

from django.db import DatabaseError
from django.test import SimpleTestCase
from django.urls import reverse


class HealthCheckTests(SimpleTestCase):
    @patch("apps.core.views.connections")
    def test_health_returns_ok_when_database_connection_succeeds(self, connections_mock):
        response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})
        connections_mock.__getitem__.return_value.ensure_connection.assert_called_once_with()

    @patch("apps.core.views.connections")
    def test_health_returns_503_when_database_connection_fails(self, connections_mock):
        connections_mock.__getitem__.return_value.ensure_connection.side_effect = DatabaseError

        response = self.client.get(reverse("health-check"))

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})
