#!/usr/bin/env bash
# Sender to samtidige bookinger af den sidste plads. Forventet: én 201 og én 409.
set -euo pipefail
API=http://localhost:3000

login() {
  curl -s -X POST "$API/auth/login" \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"Password123\"}" | jq -r .accessToken
}

ADMIN=$(login admin@holdbooking.test)
M1=$(login medlem1@holdbooking.test)
M2=$(login medlem2@holdbooking.test)

# Opret et nyt hold med præcis én plads
WID=$(curl -s -X POST "$API/workshops" \
  -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' \
  -d '{"title":"Race-test","startsAt":"2030-01-01T10:00:00Z","durationMin":60,"capacity":1}' | jq -r .id)
echo "Hold $WID oprettet med 1 plads"

book() {
  curl -s -o /dev/null -w "$1: %{http_code}\n" \
    -X POST "$API/workshops/$WID/bookings" -H "Authorization: Bearer $2"
}

# & starter begge i baggrunden på samme tid, og wait venter på begge
book medlem1 "$M1" &
book medlem2 "$M2" &
wait

# Ryd op: sletter holdet (og bookingen via CASCADE)
curl -s -o /dev/null -X DELETE "$API/workshops/$WID" -H "Authorization: Bearer $ADMIN"