// Seeder dữ liệu mẫu. Chạy lại nhiều lần vẫn an toàn (không tạo trùng).
//   node database/seed.js
// Tài khoản mẫu:
//   admin@example.com   / Admin@123
//   student@example.com / Student@123

import { randomBytes, scryptSync } from "node:crypto";

import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
try {
    process.loadEnvFile(path.join(here, "..", ".env"));
} catch {
    // dùng biến môi trường có sẵn
}
if (!process.env.DATABASE_URL) {
    console.error("Thiếu DATABASE_URL (đặt trong backend/.env hoặc biến môi trường).");
    process.exit(1);
}

// Băm mật khẩu: ưu tiên bcryptjs/bcrypt nếu dự án đã cài, nếu không dùng scrypt có sẵn của Node.
// Nếu phần đăng nhập của bạn dùng thư viện khác, hãy đổi hàm này cho khớp.
async function hashPassword(plain) {
    for (const lib of ["bcryptjs", "bcrypt"]) {
        try {
            const m = await import(lib);
            return (m.default ?? m).hash(plain, 10);
        } catch {
            // thử thư viện tiếp theo
        }
    }
    const salt = randomBytes(16).toString("hex");
    return `scrypt$${salt}$${scryptSync(plain, salt, 64).toString("hex")}`;
}

const courses = [
    {
        slug: "english-basic",
        title: "Tiếng Anh giao tiếp cơ bản",
        subject: "Ngoại ngữ",
        level: "beginner",
        description: "Nền tảng nghe nói cho người mới bắt đầu.",
        lessons: ["Chào hỏi và giới thiệu bản thân", "Số đếm và thời gian", "Hỏi đường và đi lại", "Gọi món tại nhà hàng"],
    },
    {
        slug: "math-12",
        title: "Toán 12 ôn thi THPT",
        subject: "Toán",
        level: "intermediate",
        description: "Hệ thống kiến thức trọng tâm và luyện đề.",
        lessons: ["Hàm số và đồ thị", "Mũ và logarit", "Nguyên hàm và tích phân", "Hình học không gian"],
    },
    {
        slug: "python-beginner",
        title: "Lập trình Python cho người mới",
        subject: "Lập trình",
        level: "beginner",
        description: "Từ biến và vòng lặp đến viết chương trình nhỏ.",
        lessons: ["Cài đặt và chạy chương trình đầu tiên", "Biến và kiểu dữ liệu", "Điều kiện và vòng lặp", "Hàm và module", "Đọc ghi file"],
    },
];

const packages = [
    { slug: "basic", name: "Gói Cơ bản", description: "1 khóa học, hỗ trợ AI giới hạn.", price: 199000, days: 30, quota: 50000, courses: ["english-basic"] },
    { slug: "premium", name: "Gói Premium", description: "Toàn bộ khóa học, AI thoải mái.", price: 499000, days: 90, quota: 300000, courses: ["english-basic", "math-12", "python-beginner"] },
];

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

async function main() {
    await client.connect();
    const q = (text, params) => client.query(text, params);
    await q("BEGIN");

    // --- Users ---
    const upsertUser = async (email, name, role, password) =>
        (
            await q(
                `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
                [email, await hashPassword(password), name, role],
            )
        ).rows[0].id;
    const adminId = await upsertUser("admin@example.com", "Quản trị viên", "admin", "Admin@123");
    const studentId = await upsertUser("student@example.com", "Học viên mẫu", "student", "Student@123");

    // --- Courses + lessons ---
    const courseId = {};
    const lessonIds = {};
    for (const c of courses) {
        courseId[c.slug] = (
            await q(
                `INSERT INTO courses (slug, title, subject, level, description, is_published)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title
         RETURNING id`,
                [c.slug, c.title, c.subject, c.level, c.description],
            )
        ).rows[0].id;

        const { rows: existing } = await q("SELECT id FROM lessons WHERE course_id = $1 ORDER BY position", [courseId[c.slug]]);
        if (existing.length) {
            lessonIds[c.slug] = existing.map((r) => r.id);
        } else {
            lessonIds[c.slug] = [];
            for (const [i, title] of c.lessons.entries()) {
                const r = await q(
                    `INSERT INTO lessons (course_id, title, content, position, duration_min)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
                    [courseId[c.slug], title, `Nội dung bài: ${title}`, i + 1, 20],
                );
                lessonIds[c.slug].push(r.rows[0].id);
            }
        }
    }

    // --- Packages ---
    const packageId = {};
    for (const p of packages) {
        packageId[p.slug] = (
            await q(
                `INSERT INTO course_packages (slug, name, description, price_vnd, duration_days, ai_token_quota)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
                [p.slug, p.name, p.description, p.price, p.days, p.quota],
            )
        ).rows[0].id;
        for (const cs of p.courses) {
            await q(
                "INSERT INTO package_courses (package_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
                [packageId[p.slug], courseId[cs]],
            );
        }
    }

    // --- Admin cấp gói Premium cho học viên (nếu chưa có gói active) ---
    const { rowCount: hasSub } = await q(
        "SELECT 1 FROM subscriptions WHERE user_id = $1 AND status = 'active'",
        [studentId],
    );
    if (!hasSub) {
        await q(
            `INSERT INTO subscriptions (user_id, package_id, status, starts_at, ends_at, granted_by)
       VALUES ($1, $2, 'active', now(), now() + make_interval(days => $3::int), $4)`,
            [studentId, packageId.premium, 90, adminId],
        );
    }

    // --- Ghi danh + kế hoạch học mẫu ---
    await q(
        "INSERT INTO enrollments (user_id, course_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [studentId, courseId["python-beginner"]],
    );

    const planTitle = "Học Python trong 5 ngày";
    const { rowCount: hasPlan } = await q(
        "SELECT 1 FROM study_plans WHERE user_id = $1 AND title = $2",
        [studentId, planTitle],
    );
    if (!hasPlan) {
        const plan = (
            await q(
                `INSERT INTO study_plans (user_id, title, goal, start_date, end_date, hours_per_week)
         VALUES ($1, $2, $3, current_date, current_date + 4, 7) RETURNING id`,
                [studentId, planTitle, "Nắm cơ bản Python để làm bài tập lớn",],
            )
        ).rows[0].id;
        for (const [i, lessonId] of lessonIds["python-beginner"].entries()) {
            await q(
                `INSERT INTO study_tasks (plan_id, lesson_id, title, due_date, estimated_min)
         SELECT $1::uuid, l.id, l.title, current_date + $3::int, l.duration_min
         FROM lessons l WHERE l.id = $2::uuid`,
                [plan, lessonId, i],
            );
        }
    }

    await q("COMMIT");
    console.log("✔ Seed xong: 2 user, 3 khóa học, 2 gói, 1 kế hoạch học mẫu.");
}

main()
    .catch(async (e) => {
        await client.query("ROLLBACK").catch(() => { });
        console.error("Lỗi seed:", e.message);
        process.exitCode = 1;
    })
    .finally(() => client.end());