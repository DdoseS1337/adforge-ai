ALTER TABLE "ads" ADD COLUMN "title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ads" ADD COLUMN "copies" text[];--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "hidden_ads" text[] DEFAULT '{}' NOT NULL;