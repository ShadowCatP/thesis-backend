-- CreateTable
CREATE TABLE "StreamRecording" (
    "streamId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "StreamRecording_pkey" PRIMARY KEY ("streamId")
);

-- CreateIndex
CREATE INDEX "StreamRecording_endedAt_idx" ON "StreamRecording"("endedAt");

-- AddForeignKey
ALTER TABLE "StreamRecording" ADD CONSTRAINT "StreamRecording_streamId_fkey" FOREIGN KEY ("streamId") REFERENCES "Stream"("id") ON DELETE CASCADE ON UPDATE CASCADE;
