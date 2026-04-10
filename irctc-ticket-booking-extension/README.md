# IRCTC Ticket Booking Helper

Chrome extension to prepare IRCTC booking details from one popup and apply them on IRCTC pages.

## Features

- Capture source, destination, date, quota, train number and coach preference
- Store IRCTC user name and password locally in Chrome storage
- Add or remove passenger rows dynamically
- Fill passenger name, age, sex and birth preference
- Open IRCTC quickly from the popup
- Apply the saved profile on the current IRCTC page

## Files

- `manifest.json`: Chrome extension manifest
- `popup.html`: popup user interface
- `popup.js`: popup logic and storage
- `background.js`: service worker for background actions
- `content.js`: page automation on IRCTC

## Load In Chrome

1. Open `chrome://extensions`
2. Enable Developer mode
3. Click `Load unpacked`
4. Select the `irctc-ticket-booking-extension` folder

## Notes

- IRCTC changes its DOM often, so selectors may need small updates later.
- CAPTCHA, OTP, payment, and final confirmation are intentionally left for manual completion.
- This helper is meant to fill and guide the booking steps, not bypass IRCTC security checks.
