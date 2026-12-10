-- 004: allow rows that came from a source without password hashes.
--
-- The API never returns password hashes, so an import through the API cannot
-- carry a login. Those rows are imported with a null hash and must reset their
-- password; the legacy JSON blob (which does hold the hashes) can fill them in
-- later without touching any other column.

alter table members  alter column password_hash drop not null;
alter table trainers alter column password_hash drop not null;

alter table trainers add column if not exists must_reset_password boolean not null default false;
