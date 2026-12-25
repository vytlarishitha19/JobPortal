
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const pool = require("./db");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET;

// Test API
app.get("/", (req, res) => {
    res.json({
        message: "Job Portal Backend is running successfully!"
    });
});

// Test database connection
app.get("/api/test-db", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");

        res.json({
            message: "Neon database connected successfully",
            time: result.rows[0].now
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Database connection failed"
        });
    }
});

// Create database tables
async function initializeDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(150) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(30) NOT NULL DEFAULT 'jobseeker',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS jobs (
            id SERIAL PRIMARY KEY,
            title VARCHAR(150) NOT NULL,
            company VARCHAR(150) NOT NULL,
            location VARCHAR(150),
            description TEXT NOT NULL,
            salary VARCHAR(100),
            employer_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS applications (
            id SERIAL PRIMARY KEY,
            job_id INTEGER REFERENCES jobs(id) ON DELETE CASCADE,
            applicant_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            resume TEXT,
            status VARCHAR(30) DEFAULT 'Pending',
            applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(job_id, applicant_id)
        );
    `);

    console.log("Database tables initialized");
}

// Authentication middleware
function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            error: "Authentication required"
        });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({
                error: "Invalid or expired token"
            });
        }

        req.user = user;
        next();
    });
}

// Registration API
app.post("/api/register", async (req, res) => {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                error: "All required fields must be filled"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: "Password must contain at least 8 characters"
            });
        }

        const validRoles = ["jobseeker", "employer"];

        if (role && !validRoles.includes(role)) {
            return res.status(400).json({
                error: "Invalid role"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (name, email, password, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, name, email, role`,
            [
                name,
                email.toLowerCase(),
                hashedPassword,
                role || "jobseeker"
            ]
        );

        res.status(201).json({
            message: "Registration successful",
            user: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        if (error.code === "23505") {
            return res.status(409).json({
                error: "Email already registered"
            });
        }

        res.status(500).json({
            error: "Registration failed"
        });
    }
});

// Login API
app.post("/api/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: "Email and password are required"
            });
        }

        const result = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email.toLowerCase()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const user = result.rows[0];

        const validPassword = await bcrypt.compare(
            password,
            user.password
        );

        if (!validPassword) {
            return res.status(401).json({
                error: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        res.json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Login failed"
        });
    }
});

// Get all jobs
app.get("/api/jobs", async (req, res) => {
    try {
        const { search, location } = req.query;

        const result = await pool.query(
            `SELECT jobs.*, users.name AS employer_name
             FROM jobs
             LEFT JOIN users ON jobs.employer_id = users.id
             WHERE ($1::text IS NULL OR
                    jobs.title ILIKE '%' || $1 || '%' OR
                    jobs.company ILIKE '%' || $1 || '%')
             AND ($2::text IS NULL OR
                  jobs.location ILIKE '%' || $2 || '%')
             ORDER BY jobs.created_at DESC`,
            [
                search || null,
                location || null
            ]
        );

        res.json(result.rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Unable to retrieve jobs"
        });
    }
});

// Create job
app.post("/api/jobs", authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== "employer") {
            return res.status(403).json({
                error: "Only employers can post jobs"
            });
        }

        const {
            title,
            company,
            location,
            description,
            salary
        } = req.body;

        if (!title || !company || !description) {
            return res.status(400).json({
                error: "Title, company and description are required"
            });
        }

        const result = await pool.query(
            `INSERT INTO jobs
             (title, company, location, description, salary, employer_id)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                title,
                company,
                location,
                description,
                salary,
                req.user.id
            ]
        );

        res.status(201).json({
            message: "Job posted successfully",
            job: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Unable to post job"
        });
    }
});

// Update job
app.put("/api/jobs/:id", authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== "employer") {
            return res.status(403).json({
                error: "Only employers can update jobs"
            });
        }

        const {
            title,
            company,
            location,
            description,
            salary
        } = req.body;

        const result = await pool.query(
            `UPDATE jobs
             SET title = $1,
                 company = $2,
                 location = $3,
                 description = $4,
                 salary = $5
             WHERE id = $6 AND employer_id = $7
             RETURNING *`,
            [
                title,
                company,
                location,
                description,
                salary,
                req.params.id,
                req.user.id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Job not found or unauthorized"
            });
        }

        res.json({
            message: "Job updated successfully",
            job: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Unable to update job"
        });
    }
});

// Delete job
app.delete("/api/jobs/:id", authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== "employer") {
            return res.status(403).json({
                error: "Only employers can delete jobs"
            });
        }

        const result = await pool.query(
            `DELETE FROM jobs
             WHERE id = $1 AND employer_id = $2
             RETURNING id`,
            [
                req.params.id,
                req.user.id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Job not found or unauthorized"
            });
        }

        res.json({
            message: "Job deleted successfully"
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Unable to delete job"
        });
    }
});

// Apply for a job
app.post("/api/applications", authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== "jobseeker") {
            return res.status(403).json({
                error: "Only job seekers can apply"
            });
        }

        const { job_id, resume } = req.body;

        if (!job_id) {
            return res.status(400).json({
                error: "Job ID is required"
            });
        }

        const result = await pool.query(
            `INSERT INTO applications
             (job_id, applicant_id, resume)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [
                job_id,
                req.user.id,
                resume || null
            ]
        );

        res.status(201).json({
            message: "Application submitted successfully",
            application: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        if (error.code === "23505") {
            return res.status(409).json({
                error: "You have already applied for this job"
            });
        }

        if (error.code === "23503") {
            return res.status(404).json({
                error: "Job not found"
            });
        }

        res.status(500).json({
            error: "Unable to submit application"
        });
    }
});

// Get applications
// Job seekers see their own applications.
// Employers see applications for their own jobs.
app.get("/api/applications", authenticateToken, async (req, res) => {
    try {
        let query;
        let values;

        if (req.user.role === "jobseeker") {
            query = `
                SELECT
                    applications.*,
                    jobs.title,
                    jobs.company
                FROM applications
                JOIN jobs
                    ON applications.job_id = jobs.id
                WHERE applications.applicant_id = $1
                ORDER BY applications.applied_at DESC
            `;

            values = [req.user.id];

        } else if (req.user.role === "employer") {
            query = `
                SELECT
                    applications.*,
                    jobs.title,
                    jobs.company,
                    users.name AS applicant_name,
                    users.email AS applicant_email
                FROM applications
                JOIN jobs
                    ON applications.job_id = jobs.id
                JOIN users
                    ON applications.applicant_id = users.id
                WHERE jobs.employer_id = $1
                ORDER BY applications.applied_at DESC
            `;

            values = [req.user.id];

        } else {
            return res.status(403).json({
                error: "Access denied"
            });
        }

        const result = await pool.query(query, values);

        res.json(result.rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Unable to retrieve applications"
        });
    }
});

// Update application status
app.patch(
    "/api/applications/:id/status",
    authenticateToken,
    async (req, res) => {
        try {
            if (req.user.role !== "employer") {
                return res.status(403).json({
                    error: "Only employers can update application status"
                });
            }

            const { status } = req.body;

            const allowedStatuses = [
                "Pending",
                "Reviewed",
                "Shortlisted",
                "Rejected",
                "Accepted"
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    error: "Invalid application status"
                });
            }

            const result = await pool.query(
                `UPDATE applications
                 SET status = $1
                 FROM jobs
                 WHERE applications.job_id = jobs.id
                 AND applications.id = $2
                 AND jobs.employer_id = $3
                 RETURNING applications.*`,
                [
                    status,
                    req.params.id,
                    req.user.id
                ]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: "Application not found or unauthorized"
                });
            }

            res.json({
                message: "Application status updated",
                application: result.rows[0]
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                error: "Unable to update application status"
            });
        }
    }
);

// Start server
async function startServer() {
    try {
        if (!JWT_SECRET) {
            throw new Error("JWT_SECRET is missing in .env");
        }

        await initializeDatabase();

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Job Portal API running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
}

startServer();
