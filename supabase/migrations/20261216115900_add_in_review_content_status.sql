-- Add 'in_review' workflow state to content_status enum in its own transaction
-- so subsequent migrations can safely cast/compare against 'in_review'::public.content_status.
alter type public.content_status add value if not exists 'in_review';
