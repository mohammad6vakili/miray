ALTER TABLE salon_launches
  ADD COLUMN request_id uuid,
  ADD COLUMN redeemed_at timestamptz;

CREATE UNIQUE INDEX salon_launch_request
  ON salon_launches(onboarding_session) WHERE request_id IS NOT NULL;

CREATE POLICY resume_salon_launch ON salon_launches USING (
  request_id IS NOT NULL AND onboarding_session = miray_scope('launchSession')
);
