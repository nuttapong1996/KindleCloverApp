GRANT USAGE ON SCHEMA shared TO kindle_farm, kindle_pos, kindle_backup;
GRANT USAGE ON SCHEMA farm TO kindle_farm, kindle_backup;
GRANT USAGE ON SCHEMA pos TO kindle_pos, kindle_backup;
GRANT USAGE ON SCHEMA public TO kindle_backup;
GRANT SELECT ON shared.users TO kindle_farm, kindle_pos;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.login_attempts TO kindle_farm, kindle_pos;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA farm TO kindle_farm;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA pos TO kindle_pos;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA farm TO kindle_farm;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA pos TO kindle_pos;
GRANT SELECT ON ALL TABLES IN SCHEMA shared, farm, pos, public TO kindle_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA shared, farm, pos, public TO kindle_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA farm GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kindle_farm;
ALTER DEFAULT PRIVILEGES IN SCHEMA pos GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kindle_pos;
ALTER DEFAULT PRIVILEGES IN SCHEMA farm GRANT USAGE, SELECT ON SEQUENCES TO kindle_farm;
ALTER DEFAULT PRIVILEGES IN SCHEMA pos GRANT USAGE, SELECT ON SEQUENCES TO kindle_pos;
ALTER DEFAULT PRIVILEGES IN SCHEMA shared, farm, pos, public GRANT SELECT ON TABLES TO kindle_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA shared, farm, pos, public GRANT SELECT ON SEQUENCES TO kindle_backup;

-- Restore with --no-privileges may reset function EXECUTE to PUBLIC.
REVOKE ALL ON FUNCTION pos.lock_farm_transfer_cycle(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION farm.guard_transferred_cost() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pos.lock_farm_transfer_cycle(uuid) TO kindle_pos;
