-- CreateTable
CREATE TABLE "StreamModerator" (
    "streamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StreamModerator_pkey" PRIMARY KEY ("streamId","userId")
);

-- AddForeignKey
ALTER TABLE "StreamModerator" ADD CONSTRAINT "StreamModerator_streamId_fkey" FOREIGN KEY ("streamId") REFERENCES "Stream"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StreamModerator" ADD CONSTRAINT "StreamModerator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
