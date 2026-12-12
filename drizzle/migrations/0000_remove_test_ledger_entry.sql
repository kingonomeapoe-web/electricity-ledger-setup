drop trigger if exists trg_ledger_immutable_update on public.ledger_transactions;

delete from public.ledger_transactions
where resident_id = 'b8c5227c-453c-4015-a5be-8dc18f039bef'
  and transaction_type = 'adjustment'
  and source_type = 'admin_adjustment'
  and description = 'Testing: Ok testing';

create trigger trg_ledger_immutable_update
before update or delete on public.ledger_transactions
for each row execute function public.prevent_mutation();