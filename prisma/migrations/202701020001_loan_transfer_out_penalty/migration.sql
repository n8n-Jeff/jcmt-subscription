-- Additive only: penalty and transfer-out fields on Loan, plus journal sources
-- for penalty and transfer-out postings. No existing column or row is changed.
ALTER TABLE `Loan`
    ADD COLUMN `penalty` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `transferredOut` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `transferOutAmount` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `transferOutDate` DATETIME(3) NULL;

ALTER TABLE `JournalEntry`
    MODIFY `source` ENUM('LOAN_RELEASE', 'COLLECTION', 'CASH', 'BILL', 'BILL_PAYMENT', 'MANUAL', 'OPENING', 'EARNED_RESIDUAL', 'LOAN_PENALTY', 'LOAN_TRANSFER_OUT') NOT NULL;
