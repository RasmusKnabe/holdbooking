/*
  Opretter app-kontoen med minimale rettigheder.
  Køres som admin (holdbooking), EFTER at tabellerne er oprettet:
    docker compose exec -T db psql -U holdbooking -d holdbooking -v app_password='...' < database/roles.sql
*/
CREATE ROLE holdbooking_app LOGIN PASSWORD :'app_password';

-- Giver adgang til at connecte til databasen.
GRANT CONNECT ON DATABASE holdbooking TO holdbooking_app;

-- Giver adgang til at bruge schemaet.
GRANT USAGE ON SCHEMA public TO holdbooking_app;

-- Giver adgang til at læse og skrive i alle tabeller i schemaet.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO holdbooking_app;

-- Uden denne fejler INSERT, fordi id-kolonnerne henter næste nummer fra en sequence.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO holdbooking_app;