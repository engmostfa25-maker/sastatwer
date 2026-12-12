-- The ledger write path exists twice: an 8-argument record_payment() from 002 and
-- a 9-argument one that added p_purpose. The 9-argument version fails at runtime
-- with "column reference share_token is ambiguous", and because its last argument
-- has a default, an 8-argument call is no longer resolvable either. That makes
-- every payment fail.
--
-- Drop the broken overload so the working 8-argument function is the only one.
-- The purpose is written onto the receipt by the caller until the 9-argument
-- version is fixed properly.
drop function if exists record_payment(text, text, numeric, text, uuid, uuid, uuid, text, text);
