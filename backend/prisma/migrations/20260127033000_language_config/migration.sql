-- Language configuration table for UI localization
CREATE TABLE "LanguageConfig" (
  "code" TEXT PRIMARY KEY,
  "label" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE OR REPLACE FUNCTION update_languageconfig_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updatedAt" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER languageconfig_updated_at
BEFORE UPDATE ON "LanguageConfig"
FOR EACH ROW
EXECUTE PROCEDURE update_languageconfig_updated_at();

-- Seed default languages
INSERT INTO "LanguageConfig" ("code", "label", "active")
VALUES
  ('en', 'English', true),
  ('de', 'Deutsch', true),
  ('fa', 'فارسی', true)
ON CONFLICT ("code") DO NOTHING;
