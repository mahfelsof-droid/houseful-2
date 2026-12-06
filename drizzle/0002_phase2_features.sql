CREATE TABLE `application_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`space_id` text NOT NULL,
	`lead_applicant_id` text NOT NULL,
	`status` text NOT NULL,
	`intro` text NOT NULL,
	`household_question` text,
	`decision_note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`space_id`) REFERENCES `spaces`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lead_applicant_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `app_groups_space_idx` ON `application_groups` (`space_id`);--> statement-breakpoint
CREATE INDEX `app_groups_lead_idx` ON `application_groups` (`lead_applicant_id`);--> statement-breakpoint
CREATE TABLE `university_verifications` (
	`user_id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'unverified' NOT NULL,
	`university_email` text,
	`domain` text,
	`institution_label` text,
	`method` text DEFAULT 'demo_email_code' NOT NULL,
	`verification_code` text,
	`verified_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `applications` ADD `group_id` text REFERENCES application_groups(id);--> statement-breakpoint
CREATE INDEX `applications_group_idx` ON `applications` (`group_id`);--> statement-breakpoint
ALTER TABLE `conversations` ADD `group_id` text REFERENCES application_groups(id);--> statement-breakpoint
CREATE INDEX `conversations_group_idx` ON `conversations` (`group_id`);--> statement-breakpoint
CREATE INDEX `periods_status_room_start_idx` ON `availability_periods` (`status`,`room_id`,`start_date`);--> statement-breakpoint
CREATE INDEX `rooms_space_rent_idx` ON `rooms` (`space_id`,`rent_chf`);--> statement-breakpoint
CREATE INDEX `spaces_published_area_idx` ON `spaces` (`published`,`area`,`postcode`);