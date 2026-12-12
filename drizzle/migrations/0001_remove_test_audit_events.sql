drop trigger if exists trg_audit_immutable_update on public.audit_logs;

delete from public.audit_logs
where actor_id = 'b8c5227c-453c-4015-a5be-8dc18f039bef';

create trigger trg_audit_immutable_update
before update or delete on public.audit_logs
for each row execute function public.prevent_mutation();