# Daily Weather Summary Email

## Visual Flow

```mermaid
graph TD
  Daily_7AM_Schedule["Daily 7AM Schedule"]
  Fetch_Weather_Forecast["Fetch Weather Forecast"]
  Parse_and_Format_Weather_Summary["Parse and Format Weather Summary"]
  Send_Weather_Summary_Email["Send Weather Summary Email"]
  N8M_Shim_Webhook["N8M_Shim_Webhook"]
  Shim_Flattener["Shim_Flattener"]
  Daily_7AM_Schedule --> Fetch_Weather_Forecast
  Fetch_Weather_Forecast --> Parse_and_Format_Weather_Summary
  Parse_and_Format_Weather_Summary --> Send_Weather_Summary_Email
```

# Daily Weather Summary Email

## Summary
This workflow automatically fetches the current weather forecast and delivers a beautifully formatted HTML email summary every morning at 7:00 AM. It provides key meteorological details — including temperature range, humidity, and wind speed — for a configured city directly to a recipient's inbox.

---

## Nodes Used

| Node | Type | Purpose |
|------|------|---------|
| **Daily 7AM Schedule** | Schedule Trigger | Triggers the workflow every day at 07:00 AM via a cron expression |
| **Fetch Weather Forecast** | Code | Simulates an HTTP request to retrieve weather data from OpenWeatherMap |
| **Parse and Format Weather Summary** | Code | Extracts weather fields and constructs a styled HTML email body |
| **Send Weather Summary Email** | Email Send | Sends the formatted HTML email to the configured recipient |

---

## Execution Flow

1. **Trigger** — The `Daily 7AM Schedule` node fires automatically each day at 07:00 AM using the cron expression `0 7 * * *`.

2. **Fetch Weather Data** — The `Fetch Weather Forecast` node performs an HTTP request to the OpenWeatherMap API to retrieve the current day's forecast for the configured city.

3. **Parse & Format** — The `Parse and Format Weather Summary` node extracts relevant fields (temperature min/max, feels-like, humidity, wind speed, and weather description) and assembles them into a responsive, styled HTML email template, including a weather condition icon sourced from OpenWeatherMap.

4. **Send Email** — The `Send Weather Summary Email` node dispatches the final HTML email from `weather-bot@yourdomain.com` to the designated recipient, with a dynamic subject line containing the city name and current date.

---

## Configuration Notes

- **City & Country** — Update the `city` and `country` variables inside the `Parse and Format Weather Summary` node to target your desired location.
- **API Integration** — Replace the shimmed `Fetch Weather Forecast` node with a live **HTTP Request** node pointed at the [OpenWeatherMap API](https://openweathermap.org/api), supplying a valid API key.
- **Email Addresses** — Update `fromEmail` and `toEmail` in the `Send Weather Summary Email` node with your actual sender and recipient addresses.
- **SMTP Credentials** — Ensure a valid SMTP credential is configured in n8n for the Email Send node to function correctly.