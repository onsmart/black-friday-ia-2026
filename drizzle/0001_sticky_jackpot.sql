CREATE TABLE `lead_interests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`challenge` enum('equipe','lideranca','processos','integrado','nao-sei') NOT NULL,
	`day` date NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lead_interests_id` PRIMARY KEY(`id`),
	CONSTRAINT `lead_interests_challenge_day_unique` UNIQUE(`challenge`,`day`)
);
--> statement-breakpoint
CREATE TABLE `leads` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`company` varchar(160) NOT NULL,
	`role` varchar(120) NOT NULL,
	`email` varchar(254) NOT NULL,
	`whatsapp` varchar(15) NOT NULL,
	`challenge` enum('equipe','lideranca','processos','integrado','nao-sei'),
	`consent` boolean NOT NULL,
	`consentVersion` varchar(32) NOT NULL,
	`consentedAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leads_id` PRIMARY KEY(`id`),
	CONSTRAINT `leads_email_whatsapp_unique` UNIQUE(`email`,`whatsapp`)
);
