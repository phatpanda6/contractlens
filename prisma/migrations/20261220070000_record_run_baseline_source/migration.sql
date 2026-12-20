-- The current endpoint cannot tell us which baseline an earlier check used.
ALTER TABLE "TestRun" ADD COLUMN "baselineSourceUrl" TEXT;
