"""
Lucidchart REST API Integration Client.
Handles live document creation via POST https://api.lucid.co/v1/documents,
authentication checks, exponential backoff, and live editable link retrieval.
"""
import os
import time
from typing import Dict, Any, Optional
from ..semantic_model.models import ConversionStatus


class LucidApiClient:
    API_URL = "https://api.lucid.co/v1/documents"

    def __init__(self, token: Optional[str] = None):
        self.token = token or os.environ.get("LUCID_OAUTH_TOKEN") or os.environ.get("LUCID_API_KEY")

    def is_authenticated(self) -> bool:
        return bool(self.token and len(self.token.strip()) > 5)

    def upload_document(
        self,
        lucid_package_path: str,
        title: str,
        max_retries: int = 3
    ) -> Dict[str, Any]:
        """
        Uploads a .lucid package to Lucidchart via REST API.
        If no token is available, returns status BLOCKED_BY_INTEGRATION.
        """
        try:
            import requests
        except ModuleNotFoundError as error:
            raise RuntimeError(
                "The Lucidchart upload integration requires the optional Python "
                "dependency 'requests'. Install it with: pip install requests"
            ) from error

        if not self.is_authenticated():
            return {
                "status": ConversionStatus.BLOCKED_BY_INTEGRATION,
                "document_id": None,
                "edit_url": None,
                "error": "No Lucidchart OAuth 2.0 access token found in environment (LUCID_OAUTH_TOKEN / LUCID_API_KEY).",
                "resolution": "Provide a valid token via LUCID_OAUTH_TOKEN environment variable or use the generated .lucid / .drawio editable packages for manual 1-click import."
            }

        if not os.path.exists(lucid_package_path):
            return {
                "status": ConversionStatus.FAILED,
                "document_id": None,
                "edit_url": None,
                "error": f"Package file not found: {lucid_package_path}",
                "resolution": "Verify that package generation completed successfully before uploading."
            }

        headers = {
            "Authorization": f"Bearer {self.token.strip()}"
        }

        retries = 0
        backoff = 2.0

        while retries <= max_retries:
            try:
                with open(lucid_package_path, "rb") as f:
                    files = {
                        "file": (os.path.basename(lucid_package_path), f, "application/zip")
                    }
                    data = {
                        "title": title,
                        "product": "lucidchart"
                    }

                    response = requests.post(
                        self.API_URL,
                        headers=headers,
                        files=files,
                        data=data,
                        timeout=30
                    )

                if response.status_code in (200, 201):
                    res_data = response.json()
                    doc_id = res_data.get("documentId") or res_data.get("id")
                    edit_url = f"https://lucid.app/lucidchart/{doc_id}/edit"
                    return {
                        "status": ConversionStatus.SUCCESS,
                        "document_id": doc_id,
                        "edit_url": edit_url,
                        "error": None
                    }

                elif response.status_code == 429:
                    retry_after = int(response.headers.get("Retry-After", backoff))
                    time.sleep(retry_after)
                    retries += 1
                    backoff *= 2
                    continue

                elif response.status_code in (401, 403):
                    return {
                        "status": ConversionStatus.BLOCKED_BY_INTEGRATION,
                        "document_id": None,
                        "edit_url": None,
                        "error": f"Lucid API authentication failed (HTTP {response.status_code}): {response.text}",
                        "resolution": "Verify OAuth 2.0 permissions and token validity."
                    }

                else:
                    return {
                        "status": ConversionStatus.FAILED,
                        "document_id": None,
                        "edit_url": None,
                        "error": f"Lucid API error HTTP {response.status_code}: {response.text}",
                        "resolution": "Check payload structure or Lucid API status."
                    }

            except Exception as e:
                retries += 1
                if retries > max_retries:
                    return {
                        "status": ConversionStatus.FAILED,
                        "document_id": None,
                        "edit_url": None,
                        "error": f"Connection exception during Lucid API call: {str(e)}",
                        "resolution": "Check network connectivity to api.lucid.co."
                    }
                time.sleep(backoff)
                backoff *= 2

        return {
            "status": ConversionStatus.FAILED,
            "document_id": None,
            "edit_url": None,
            "error": "Exceeded maximum retry attempts connecting to Lucid API.",
            "resolution": "Retry when api.lucid.co is accessible."
        }
