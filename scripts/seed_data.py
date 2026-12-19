"""Seed one sample Secret Santa group into DynamoDB Local."""

from __future__ import annotations

import os

import boto3
from botocore.exceptions import ClientError

TABLE_NAME = os.environ.get("TABLE_NAME", "SecretSantaTable")
ENDPOINT_URL = os.environ.get("DYNAMODB_ENDPOINT", "http://localhost:8000")
REGION_NAME = os.environ.get("AWS_DEFAULT_REGION", "ap-south-1")

SAMPLE_GROUP = {
    "PK": "GROUP#group-123",
    "SK": "META",
    "organizerId": "user-organizer",
    "members": ["user-organizer", "user-1", "user-2", "user-3"],
    "restrictedPairs": [["user-1", "user-2"]],
    "status": "OPEN",
}


def seed_data() -> None:
    """Insert the sample group matching events/*.json if it does not already exist."""
    dynamodb = boto3.resource(
        "dynamodb",
        endpoint_url=ENDPOINT_URL,
        region_name=REGION_NAME,
        aws_access_key_id="local",
        aws_secret_access_key="local",
    )
    table = dynamodb.Table(TABLE_NAME)

    try:
        table.put_item(
            Item=SAMPLE_GROUP,
            ConditionExpression="attribute_not_exists(PK) AND attribute_not_exists(SK)",
        )
    except ClientError as exc:
        error_code = exc.response.get("Error", {}).get("Code")
        if error_code == "ConditionalCheckFailedException":
            print(
                f"Item PK='{SAMPLE_GROUP['PK']}', SK='{SAMPLE_GROUP['SK']}' "
                f"already exists in '{TABLE_NAME}'. Skipping seed."
            )
            return
        raise

    print(
        f"Seeded PK='{SAMPLE_GROUP['PK']}', SK='{SAMPLE_GROUP['SK']}' "
        f"into '{TABLE_NAME}' at {ENDPOINT_URL}."
    )


if __name__ == "__main__":
    seed_data()
