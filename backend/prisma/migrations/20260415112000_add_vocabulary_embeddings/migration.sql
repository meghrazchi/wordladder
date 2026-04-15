-- Enable pgvector extension for semantic search
CREATE EXTENSION IF NOT EXISTS vector;

-- Add embedding column
ALTER TABLE "Vocabulary"
ADD COLUMN IF NOT EXISTS "embedding" vector(1536);

-- Optional ANN index for faster nearest-neighbor search.
-- Some pgvector versions may not support ivfflat; skip silently in that case.
DO $$
BEGIN
  BEGIN
    CREATE INDEX IF NOT EXISTS "Vocabulary_embedding_ivfflat_idx"
      ON "Vocabulary"
      USING ivfflat ("embedding" vector_cosine_ops)
      WITH (lists = 100);
  EXCEPTION
    WHEN undefined_object OR feature_not_supported OR invalid_parameter_value THEN
      RAISE NOTICE 'Skipping ivfflat index creation (unsupported pgvector/index method)';
  END;
END $$;
