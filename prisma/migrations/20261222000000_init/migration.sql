-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('NEW', 'READING', 'IN_REVIEW', 'AWAITING_SUPPLIER', 'POSTING', 'POST_FAILED', 'POSTED', 'REJECTED');

-- CreateTable
CREATE TABLE "Workspace" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "mcpTokenHash" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "accountingMode" TEXT NOT NULL DEFAULT 'timeout_after_save',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "workspaceId" UUID NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vatNumber" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "bankAccount" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("workspaceId","id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "workspaceId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "orderedOn" DATE NOT NULL,
    "requester" TEXT NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("workspaceId","number")
);

-- CreateTable
CREATE TABLE "PurchaseOrderLine" (
    "workspaceId" UUID NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitPrice" DECIMAL(12,4) NOT NULL,
    "accountCode" TEXT NOT NULL,

    CONSTRAINT "PurchaseOrderLine_pkey" PRIMARY KEY ("workspaceId","orderNumber","lineNo")
);

-- CreateTable
CREATE TABLE "GoodsReceipt" (
    "workspaceId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "receivedOn" DATE NOT NULL,
    "receivedBy" TEXT NOT NULL,
    "lines" JSONB NOT NULL,

    CONSTRAINT "GoodsReceipt_pkey" PRIMARY KEY ("workspaceId","number")
);

-- CreateTable
CREATE TABLE "Bill" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "supplierId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "normalizedNumber" TEXT NOT NULL,
    "invoiceDate" DATE NOT NULL,
    "currency" TEXT NOT NULL,
    "grossMinor" INTEGER NOT NULL,
    "orderNumber" TEXT,
    "orderLines" JSONB NOT NULL,
    "invoiceId" UUID,
    "externalId" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "sampleId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'NEW',
    "version" INTEGER NOT NULL DEFAULT 1,
    "extraction" JSONB,
    "supplierId" TEXT,
    "orderNumber" TEXT,
    "linePairs" JSONB,
    "proposal" JSONB,
    "corrections" JSONB NOT NULL DEFAULT '[]',
    "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentRun" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "mode" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "metrics" JSONB,
    "error" TEXT,

    CONSTRAINT "AgentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentStep" (
    "runId" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "tool" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "output" JSONB NOT NULL,
    "outcome" TEXT NOT NULL,
    "durationMs" INTEGER NOT NULL,

    CONSTRAINT "AgentStep_pkey" PRIMARY KEY ("runId","index")
);

-- CreateTable
CREATE TABLE "Clearance" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "findingKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Clearance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Posting" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "entry" JSONB NOT NULL,
    "approvedBy" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "externalId" TEXT,

    CONSTRAINT "Posting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostingAttempt" (
    "postingId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "outcome" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "durationMs" INTEGER NOT NULL,

    CONSTRAINT "PostingAttempt_pkey" PRIMARY KEY ("postingId","number")
);

-- CreateTable
CREATE TABLE "SupplierMessage" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "approvedBy" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" BIGSERIAL NOT NULL,
    "workspaceId" UUID NOT NULL,
    "invoiceId" UUID,
    "actorKind" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingBill" (
    "id" TEXT NOT NULL,
    "workspaceId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountingRequest" (
    "id" BIGSERIAL NOT NULL,
    "workspaceId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageCounter" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "UsageCounter_pkey" PRIMARY KEY ("key","windowStart")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_tokenHash_key" ON "Workspace"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_mcpTokenHash_key" ON "Workspace"("mcpTokenHash");

-- CreateIndex
CREATE INDEX "Workspace_expiresAt_idx" ON "Workspace"("expiresAt");

-- CreateIndex
CREATE INDEX "PurchaseOrder_workspaceId_supplierId_idx" ON "PurchaseOrder"("workspaceId", "supplierId");

-- CreateIndex
CREATE INDEX "GoodsReceipt_workspaceId_orderNumber_idx" ON "GoodsReceipt"("workspaceId", "orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Bill_invoiceId_key" ON "Bill"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Bill_workspaceId_supplierId_normalizedNumber_key" ON "Bill"("workspaceId", "supplierId", "normalizedNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_workspaceId_sampleId_key" ON "Invoice"("workspaceId", "sampleId");

-- CreateIndex
CREATE INDEX "AgentRun_invoiceId_startedAt_idx" ON "AgentRun"("invoiceId", "startedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Clearance_invoiceId_findingKey_fingerprint_key" ON "Clearance"("invoiceId", "findingKey", "fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "Posting_invoiceId_key" ON "Posting"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Posting_idempotencyKey_key" ON "Posting"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SupplierMessage_invoiceId_idx" ON "SupplierMessage"("invoiceId");

-- CreateIndex
CREATE INDEX "AuditEvent_workspaceId_id_idx" ON "AuditEvent"("workspaceId", "id" DESC);

-- CreateIndex
CREATE INDEX "AuditEvent_invoiceId_id_idx" ON "AuditEvent"("invoiceId", "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "AccountingBill_idempotencyKey_key" ON "AccountingBill"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AccountingBill_workspaceId_idx" ON "AccountingBill"("workspaceId");

-- CreateIndex
CREATE INDEX "AccountingRequest_workspaceId_idempotencyKey_idx" ON "AccountingRequest"("workspaceId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "UsageCounter_windowStart_idx" ON "UsageCounter"("windowStart");

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_workspaceId_supplierId_fkey" FOREIGN KEY ("workspaceId", "supplierId") REFERENCES "Supplier"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_workspaceId_orderNumber_fkey" FOREIGN KEY ("workspaceId", "orderNumber") REFERENCES "PurchaseOrder"("workspaceId", "number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_workspaceId_orderNumber_fkey" FOREIGN KEY ("workspaceId", "orderNumber") REFERENCES "PurchaseOrder"("workspaceId", "number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_workspaceId_supplierId_fkey" FOREIGN KEY ("workspaceId", "supplierId") REFERENCES "Supplier"("workspaceId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentStep" ADD CONSTRAINT "AgentStep_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Clearance" ADD CONSTRAINT "Clearance_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Posting" ADD CONSTRAINT "Posting_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostingAttempt" ADD CONSTRAINT "PostingAttempt_postingId_fkey" FOREIGN KEY ("postingId") REFERENCES "Posting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierMessage" ADD CONSTRAINT "SupplierMessage_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingBill" ADD CONSTRAINT "AccountingBill_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountingRequest" ADD CONSTRAINT "AccountingRequest_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules Prisma cannot express. They hold even if application code is wrong.
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "order_line_positive" CHECK ("quantity" > 0 AND "unitPrice" >= 0);
ALTER TABLE "Bill" ADD CONSTRAINT "bill_gross_positive" CHECK ("grossMinor" > 0);
ALTER TABLE "UsageCounter" ADD CONSTRAINT "usage_count_positive" CHECK ("count" >= 0);
ALTER TABLE "AgentStep" ADD CONSTRAINT "agent_step_outcome" CHECK ("outcome" IN ('ok', 'error', 'refused'));

-- At most one agent may be reading an invoice at a time.
CREATE UNIQUE INDEX "AgentRun_one_running_per_invoice" ON "AgentRun" ("invoiceId") WHERE "status" = 'running';

-- The audit log is append-only. DELETE stays possible because an expired demo
-- workspace is removed as a whole.
CREATE FUNCTION reject_audit_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit events cannot be changed';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AuditEvent_append_only" BEFORE UPDATE ON "AuditEvent"
FOR EACH ROW EXECUTE FUNCTION reject_audit_update();
