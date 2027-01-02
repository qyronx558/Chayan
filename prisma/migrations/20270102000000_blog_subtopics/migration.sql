-- Two levels of blog topics: a topic, and the subtopics below it.
ALTER TABLE "BlogCategory" ADD COLUMN IF NOT EXISTS "parentId" TEXT;
CREATE INDEX IF NOT EXISTS "BlogCategory_parentId_idx" ON "BlogCategory"("parentId");
ALTER TABLE "BlogCategory" DROP CONSTRAINT IF EXISTS "BlogCategory_parentId_fkey";
ALTER TABLE "BlogCategory" ADD CONSTRAINT "BlogCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "BlogCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A database without the blog's topics, such as a fresh one, only gets News.
INSERT INTO "BlogCategory" ("id", "name", "slug", "description", "icon", "color")
VALUES ('topic_news', 'News', 'news', 'What happened, why it matters and what comes next.', 'Newspaper', 'red')
ON CONFLICT DO NOTHING;

INSERT INTO "BlogCategory" ("id", "name", "slug", "description", "parentId")
SELECT 'topic_' || replace(sub."slug", '-', '_'), sub."name", sub."slug", sub."description", parent."id"
FROM (VALUES
  ('news', 'India', 'india', 'National news and government decisions, explained.'),
  ('news', 'World', 'world', 'Big events outside India and what they mean here.'),
  ('news', 'Business', 'business', 'Companies, markets and the economy.'),
  ('news', 'Science & Space', 'science-space', 'Discoveries, missions and research.'),
  ('news', 'Sports', 'sports', 'Tournaments, results and the people behind them.'),
  ('jobs-exams', 'Recruitment Updates', 'recruitment-updates', 'New vacancies, posts, eligibility and last dates.'),
  ('jobs-exams', 'Exam Preparation', 'exam-preparation', 'Study plans and calendars for recruitment exams.'),
  ('jobs-exams', 'Apprenticeships & Internships', 'apprenticeships-internships', 'Stipends, seats and how to apply.'),
  ('jobs-exams', 'Pay & Pension', 'pay-pension', 'Pay commissions, dearness allowance and pension choices.'),
  ('ai-technology', 'How AI Works', 'how-ai-works', 'The ideas and systems behind AI models, step by step.'),
  ('ai-technology', 'AI Tools & Courses', 'ai-tools-courses', 'Tools and free courses that are worth your time.'),
  ('ai-technology', 'AI & Jobs', 'ai-jobs', 'How AI changes work and hiring.'),
  ('ai-technology', 'Online Safety', 'online-safety', 'Scams, privacy and safe use of your phone.'),
  ('career-skills', 'Resume & LinkedIn', 'resume-linkedin', 'Resumes, profiles and what recruiters look for.'),
  ('career-skills', 'First Job & Workplace Rights', 'first-job-workplace-rights', 'Offer letters, salary, leaving a job and labour codes.'),
  ('career-skills', 'Skills & Hiring Trends', 'skills-hiring-trends', 'Where companies hire and which skills they want.'),
  ('personal-finance', 'Tax', 'tax', 'Income tax rules, returns and proofs.'),
  ('personal-finance', 'Loans & Credit', 'loans-credit', 'EMIs, interest rates and credit scores.'),
  ('personal-finance', 'Savings & Investing', 'savings-investing', 'Small savings, deposits and building wealth.'),
  ('personal-finance', 'Banking Rules', 'banking-rules', 'Your rights and the rules that banks follow.'),
  ('study-learning', 'Board Exams', 'board-exams', 'Class 10 and 12 rules, papers and plans.'),
  ('study-learning', 'Entrance Exams', 'entrance-exams', 'JEE, NEET, CUET, GATE and college admission.'),
  ('study-learning', 'Study Techniques', 'study-techniques', 'Methods that help you remember more.'),
  ('productivity-lifestyle', 'Habits & Focus', 'habits-focus', 'Routines, phone use and getting things done.'),
  ('productivity-lifestyle', 'Holidays & Travel', 'holidays-travel', 'Holiday lists, long weekends and travel rules.'),
  ('productivity-lifestyle', 'Health & Safety', 'health-safety', 'Weather, air quality and staying well.')
) AS sub("parentSlug", "name", "slug", "description")
JOIN "BlogCategory" AS parent ON parent."slug" = sub."parentSlug"
ON CONFLICT DO NOTHING;

-- Sorts the existing posts. A post that already has a subtopic is left alone.
UPDATE "BlogPost" AS post
SET "categoryId" = target."id"
FROM (VALUES
  ('rrb-group-d-2027-35600-posts-apply-5-jan-to-3-feb', 'recruitment-updates'),
  ('ppsc-assistant-professor-2026-1091-posts-apply-by-31-jan', 'recruitment-updates'),
  ('up-police-constable-2026-2954-posts-apply-by-10-january', 'recruitment-updates'),
  ('uiic-assistant-2026-400-posts-last-date-14-jan-eligibility', 'recruitment-updates'),
  ('nabard-grade-a-2027-158-posts-apply-by-11-jan-prelims-1-feb', 'recruitment-updates'),
  ('oicl-ao-2026-596-posts-apply-by-12-jan-prelims-25-jan', 'recruitment-updates'),
  ('ippb-recruitment-2026-285-deputation-posts-who-can-apply', 'recruitment-updates'),
  ('bank-of-maharashtra-generalist-officer-scale-2-recruitment-2026-500-posts', 'recruitment-updates'),
  ('rrb-group-d-2027-35600-vacancies-approved', 'recruitment-updates'),
  ('rrb-group-d-2026-revised-cbt-schedule-out-for-22195-posts', 'recruitment-updates'),
  ('ssc-cgl-2026-out-12256-vacancies', 'recruitment-updates'),
  ('upsc-calendar-2027-cse-form-13-jan-every-exam-date', 'exam-preparation'),
  ('upsc-prelims-2027-150-days-phase-wise-study-plan', 'exam-preparation'),
  ('govt-exam-prep-with-full-time-job-weekly-routine-2027', 'exam-preparation'),
  ('rrc-wr-apprentice-2027-6473-seats-apply-by-23-january', 'apprenticeships-internships'),
  ('pm-internship-scheme-2027-rs-9000-stipend-new-rules', 'apprenticeships-internships'),
  ('pm-internship-scheme-2026-final-year-students-rs-9000', 'apprenticeships-internships'),
  ('government-internships-2027-stipends-eligibility-dates', 'apprenticeships-internships'),
  ('apprentice-stipend-2026-nats-vs-naps-rates-how-to-apply', 'apprenticeships-internships'),
  ('ups-vs-nps-2027-which-pension-new-govt-employee-pick', 'pay-pension'),
  ('8th-pay-commission-fitment-factor-explained-with-examples', 'pay-pension'),
  ('da-hike-january-2027-67-or-68-calculation', 'pay-pension'),
  ('mixture-of-experts-explained-how-llm-routers-pick-experts', 'how-ai-works'),
  ('lora-explained-fine-tune-llms-by-training-0-39-percent-of-a-layer', 'how-ai-works'),
  ('flashattention-explained-how-llms-make-attention-fast-on-gpus', 'how-ai-works'),
  ('llm-quantization-explained-fp16-to-4-bit-nvfp4-awq', 'how-ai-works'),
  ('speculative-decoding-explained-how-llms-generate-text-faster', 'how-ai-works'),
  ('how-ai-agents-work-agent-loop-tool-calling-mcp', 'how-ai-works'),
  ('kv-cache-explained-why-long-ai-chats-need-gpu-memory', 'how-ai-works'),
  ('kubernetes-architecture-explained-v1-38-gpus', 'how-ai-works'),
  ('vector-databases-explained-how-hnsw-search-works', 'how-ai-works'),
  ('mixture-of-experts-explained-deepseek-v3-37b-of-671b', 'how-ai-works'),
  ('yuva-ai-for-all-free-govt-ai-course-certificate', 'ai-tools-courses'),
  ('ai-technology-trends-2026-what-every-government-job-aspirant-should-know', 'ai-jobs'),
  ('will-ai-replace-government-jobs-in-india', 'ai-jobs'),
  ('scam-proof-your-phone-2027-30-minute-safety-checklist', 'online-safety'),
  ('linkedin-profile-for-freshers-2027-7-fixes-recruiters-notice', 'resume-linkedin'),
  ('ats-resume-for-freshers-2027-how-screening-works-what-to-fix', 'resume-linkedin'),
  ('resigning-2027-final-salary-2-days-labour-codes', 'first-job-workplace-rights'),
  ('offer-letter-2027-50-percent-wage-rule-rs-25000-pf-ceiling', 'first-job-workplace-rights'),
  ('first-job-checklist-2027-uan-appointment-letter-tax-forms', 'first-job-workplace-rights'),
  ('fixed-term-job-gratuity-rights-under-labour-codes', 'first-job-workplace-rights'),
  ('fresher-jobs-2027-where-hiring-is-growing-naukri-data', 'skills-hiring-trends'),
  ('10-particular-skills-you-should-learn-right-now-to-boost-your-career', 'skills-hiring-trends'),
  ('career-and-skills-in-2026-what-you-need-to-build-a-future-ready-career', 'skills-hiring-trends'),
  ('old-vs-new-tax-regime-fy-2026-27-break-even-by-salary', 'tax'),
  ('investment-proof-2026-27-form-124-hra-80c-checklist', 'tax'),
  ('belated-itr-last-date-31-dec-2026-belated-vs-revised-vs-itr-u', 'tax'),
  ('repo-rate-6-percent-home-loan-emi-rise-examples', 'loans-credit'),
  ('repo-rate-6-percent-rbi-hike-emi-fd', 'loans-credit'),
  ('credit-score-updates-4-times-a-month-what-it-means-2027', 'loans-credit'),
  ('small-savings-rates-jan-mar-2027-ppf-ssy-after-repo-hike', 'savings-investing'),
  ('passive-income-ideas-for-salaried-employees-in-india', 'savings-investing'),
  ('personal-finance-for-salaried-employees-and-government-job-aspirants-in-2026', 'savings-investing'),
  ('rbi-fraud-compensation-2027-how-to-claim-up-to-rs-25000', 'banking-rules'),
  ('new-rules-from-1-january-2027-bank-sms-loans-sim', 'banking-rules'),
  ('cbse-board-exam-2027-45-day-study-plan-date-sheet', 'board-exams'),
  ('cbse-board-exam-2027-53-day-revision-plan-date-sheet', 'board-exams'),
  ('cbse-class-12-2027-how-to-ace-50-percent-competency-based-questions', 'board-exams'),
  ('cbse-class-10-second-board-exam-2027-rules-how-to-decide', 'board-exams'),
  ('cbse-practical-exam-2027-from-1-jan-rules-marks-viva-prep', 'board-exams'),
  ('gate-2027-revision-plan-36-days-to-the-6-february-exam', 'entrance-exams'),
  ('du-admission-2027-best-of-three-cuet-rule-subject-choice', 'entrance-exams'),
  ('neet-2027-cbt-mode-how-to-switch-from-omr-to-computer-tests', 'entrance-exams'),
  ('jee-main-2027-session-1-city-slip-date-3-week-final-plan', 'entrance-exams'),
  ('active-recall-spaced-revision-board-exams-2027', 'study-techniques'),
  ('digital-detox-plan-2027-14-day-phone-reset-for-students', 'habits-focus'),
  ('new-year-2027-resolutions-that-last-4-week-plan', 'habits-focus'),
  ('viral-productivity-trends-explained-bed-rotting-quiet-ambition-monk-mode', 'habits-focus'),
  ('productivity-and-lifestyle-hacks-that-actually-work-the-complete-guide-to-getting-more-done-without-burning-out', 'habits-focus'),
  ('long-weekends-2027-holiday-planner-10-leaves-32-days-off', 'holidays-travel'),
  ('bank-holidays-january-2027-city-wise-list-long-weekend', 'holidays-travel'),
  ('central-govt-holiday-list-2027-long-weekends-leave-plan', 'holidays-travel'),
  ('winter-train-travel-2027-fog-delays-new-refund-rules', 'holidays-travel'),
  ('cold-wave-safety-what-imd-warnings-mean-how-to-stay-warm', 'health-safety'),
  ('smog-season-guide-how-to-read-aqi-and-plan-your-day', 'health-safety')
) AS plan("postSlug", "topicSlug")
JOIN "BlogCategory" AS target ON target."slug" = plan."topicSlug" AND target."parentId" IS NOT NULL
WHERE post."slug" = plan."postSlug"
  AND NOT EXISTS (SELECT 1 FROM "BlogCategory" AS current WHERE current."id" = post."categoryId" AND current."parentId" IS NOT NULL);
