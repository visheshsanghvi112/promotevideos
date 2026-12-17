-- Revoke direct RPC execution of trigger function from public/anon/authenticated
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Add covering indexes on foreign keys for query & delete performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_participations_user ON public.campaign_participations(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_org ON public.campaigns(org_id);
CREATE INDEX IF NOT EXISTS idx_submissions_participation ON public.content_submissions(participation_id);
CREATE INDEX IF NOT EXISTS idx_submissions_social_acc ON public.content_submissions(social_account_id);
CREATE INDEX IF NOT EXISTS idx_fraud_flags_resolved_by ON public.fraud_flags(resolved_by);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_tx ON public.ledger_entries(tx_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON public.org_members(user_id);
CREATE INDEX IF NOT EXISTS idx_organizations_owner ON public.organizations(owner_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_campaign ON public.payment_orders(campaign_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_org ON public.payment_orders(org_id);
CREATE INDEX IF NOT EXISTS idx_social_accounts_user ON public.social_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_user ON public.withdrawal_requests(user_id);
