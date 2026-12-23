-- Admin support can look up confirmed but unapplied charges without seeing pending checkouts.
CREATE POLICY review_confirmed_payments ON subscription_checkouts FOR SELECT USING (
  miray_scope('admin') = 'true' AND state = 'review'
);
