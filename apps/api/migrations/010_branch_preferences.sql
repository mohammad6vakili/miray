-- These fields stay under the existing salon and branch ownership policies.
-- Existing and newly created salons start with reminders and deposits disabled.
ALTER TABLE salons
  ADD COLUMN telegram text NOT NULL DEFAULT '' CHECK (length(telegram) <= 32),
  ADD COLUMN whatsapp text NOT NULL DEFAULT '' CHECK (whatsapp = '' OR whatsapp ~ '^09[0-9]{9}$'),
  ADD COLUMN preferences jsonb NOT NULL DEFAULT '{
    "bookingWindowDays":30, "minimumNoticeMinutes":60, "slotMinutes":15,
    "depositToman":0, "reminderMinutes":0, "notifyOnBooking":false
  }' CHECK (jsonb_typeof(preferences) = 'object'),
  ADD COLUMN gallery jsonb NOT NULL DEFAULT '[]'
    CHECK (jsonb_typeof(gallery) = 'array' AND jsonb_array_length(gallery) <= 6);

ALTER TABLE branches
  ADD COLUMN location jsonb CHECK (jsonb_typeof(location) = 'object'),
  ADD COLUMN exceptions jsonb NOT NULL DEFAULT '[]'
    CHECK (jsonb_typeof(exceptions) = 'array' AND jsonb_array_length(exceptions) <= 60),
  ADD COLUMN exceptions_version integer NOT NULL DEFAULT 0 CHECK (exceptions_version >= 0);
