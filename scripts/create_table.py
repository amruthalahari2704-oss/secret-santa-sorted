"""Create the SecretSantaTable in DynamoDB Local."""

from __future__ import annotations

import os

import boto3
from botocore.exceptions import ClientError

TABLE_NAME = os.environ.get("TABLE_NAME", "SecretSantaTable")
ENDPOINT_URL = os.environ.get("DYNAMODB_ENDPOINT", "http://localhost:8000")
REGION_NAME = os.environ.get("AWS_DEFAULT_REGION", "ap-south-1")


def create_table() -> None:
    """Create SecretSantaTable with PK/SK keys and 5/5 provisioned capacity."""
    client = boto3.client(
        "dynamodb",
        endpoint_url=ENDPOINT_URL,
        region_name=REGION_NAME,
        aws_access_key_id="local",
        aws_secret_access_key="local",
    )

    try:
        client.create_table(
            TableName=TABLE_NAME,
            AttributeDefinitions=[
                {"AttributeName": "PK", "AttributeType": "S"},
                {"AttributeName": "SK", "AttributeType": "S"},
            ],
            KeySchema=[
                {"AttributeName": "PK", "KeyType": "HASH"},
                {"AttributeName": "SK", "KeyType": "RANGE"},
            ],
            ProvisionedThroughput={
                "ReadCapacityUnits": 5,
                "WriteCapacityUnits": 5,
            },
        )
    except ClientError as exc:
        error_code = exc.response.get("Error", {}).get("Code")
        if error_code == "ResourceInUseException":
            print(f"Table '{TABLE_NAME}' already exists. Skipping creation.")
            return
        raise

    waiter = client.get_waiter("table_exists")
    waiter.wait(TableName=TABLE_NAME)
    print(f"Created table '{TABLE_NAME}' at {ENDPOINT_URL} ({REGION_NAME}).")


if __name__ == "__main__":
    create_table()
