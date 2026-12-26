import { useEffect, useState } from "react";
import API from "./api";
import "./App.css";

function App() {
  const [jobs, setJobs] = useState([]);
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showAuth, setShowAuth] = useState(false);
  const [isLogin, setIsLogin] = useState(true);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "jobseeker",
  });

  const [token, setToken] = useState(
    localStorage.getItem("token") || ""
  );

  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem("user") || "null")
  );

  const [showJobForm, setShowJobForm] = useState(false);

  const [jobForm, setJobForm] = useState({
    title: "",
    company: "",
    location: "",
    description: "",
    job_type: "Full Time",
    salary: "",
  });

  const [applications, setApplications] = useState([]);
  const [applicationLoading, setApplicationLoading] = useState(false);
  const [applicationError, setApplicationError] = useState("");
  const [updatingApplication, setUpdatingApplication] = useState(null);

  // Fetch Jobs
  const fetchJobs = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await API.get("/jobs", {
        params: { search, location },
      });

      setJobs(response.data);
    } catch (err) {
      setError("Unable to load jobs. Please check the backend server.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  // Fetch Applications
  const fetchApplications = async () => {
    if (!token || !user) return;

    try {
      setApplicationLoading(true);
      setApplicationError("");

      const response = await API.get("/applications", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setApplications(response.data);
    } catch (err) {
      console.error(err);
      setApplicationError(
        err.response?.data?.error || "Unable to load applications."
      );
    } finally {
      setApplicationLoading(false);
    }
  };

  useEffect(() => {
    if (token && user) {
      fetchApplications();
    } else {
      setApplications([]);
    }
  }, [token, user]);

  // Search Jobs
  const handleSearch = (e) => {
    e.preventDefault();
    fetchJobs();
  };

  // Login and Registration
  const handleAuth = async (e) => {
    e.preventDefault();

    try {
      if (!isLogin) {
        await API.post("/register", form);

        alert("Registration successful! Please log in.");

        setIsLogin(true);

        setForm({
          name: "",
          email: form.email,
          password: "",
          role: "jobseeker",
        });

        return;
      }

      const response = await API.post("/login", {
        email: form.email,
        password: form.password,
      });

      const receivedToken = response.data.token;
      const loggedInUser = response.data.user;

      if (!receivedToken || !loggedInUser) {
        throw new Error("Invalid login response from server.");
      }

      localStorage.setItem("token", receivedToken);
      localStorage.setItem("user", JSON.stringify(loggedInUser));

      setToken(receivedToken);
      setUser(loggedInUser);
      setShowAuth(false);

      setForm({
        name: "",
        email: "",
        password: "",
        role: "jobseeker",
      });

      alert("Login successful!");
    } catch (err) {
      alert(
        err.response?.data?.error ||
          err.response?.data?.message ||
          err.message ||
          "Authentication failed."
      );
    }
  };

  // Logout
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setToken("");
    setUser(null);
    setShowJobForm(false);
    setShowAuth(false);
    setApplications([]);

    alert("Logged out successfully.");
  };

  // Add Job
  const handleAddJob = async (e) => {
    e.preventDefault();

    try {
      await API.post("/jobs", jobForm, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      alert("Job added successfully!");

      setShowJobForm(false);

      setJobForm({
        title: "",
        company: "",
        location: "",
        description: "",
        job_type: "Full Time",
        salary: "",
      });

      fetchJobs();
    } catch (err) {
      alert(
        err.response?.data?.error ||
          "Unable to add job. Please check your employer account."
      );
    }
  };

  // Apply for Job
  const handleApply = async (jobId) => {
    if (!token) {
      alert("Please login before applying for a job.");
      setShowAuth(true);
      setIsLogin(true);
      return;
    }

    if (user?.role !== "jobseeker") {
      alert("Only job seekers can apply for jobs.");
      return;
    }

    const resume = window.prompt(
      "Enter your resume details or resume text:"
    );

    if (resume === null) return;

    if (!resume.trim()) {
      alert("Please enter your resume details.");
      return;
    }

    try {
      const response = await API.post(
        "/applications",
        {
          job_id: jobId,
          resume,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      alert(response.data.message || "Application submitted successfully!");

      fetchApplications();
    } catch (err) {
      alert(
        err.response?.data?.error ||
          "Unable to submit your application."
      );
    }
  };

  // Update Application Status
  const handleStatusUpdate = async (applicationId, status) => {
    try {
      setUpdatingApplication(applicationId);

      const response = await API.patch(
        `/applications/${applicationId}/status`,
        { status },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      alert(response.data.message || "Application status updated.");

      await fetchApplications();
    } catch (err) {
      alert(
        err.response?.data?.error ||
          "Unable to update application status."
      );
    } finally {
      setUpdatingApplication(null);
    }
  };

  return (
    <div className="jobportal">

      {/* HOME PAGE - Hidden while Login or Job Form is open */}
      {!showAuth && !showJobForm && (
        <>
          {/* Navigation */}
          <header className="navbar">
            <h2>JobPortal</h2>

            <nav>
              <a href="/">Home</a>
              <a href="#jobs">Jobs</a>

              {user?.role === "employer" && (
                <a href="#employer-dashboard">Applications</a>
              )}

              <a href="#about">About</a>

              {token ? (
                <>
                  <span>Welcome, {user?.name || user?.email}</span>

                  {user?.role === "employer" && (
                    <button onClick={() => setShowJobForm(true)}>
                      Post a Job
                    </button>
                  )}

                  <button onClick={handleLogout}>Logout</button>
                </>
              ) : (
                <button
                  onClick={() => {
                    setIsLogin(true);
                    setShowAuth(true);
                  }}
                >
                  Login / Register
                </button>
              )}
            </nav>
          </header>

          {/* Hero Section */}
          <section className="hero-section">
            <h1>Find Your Dream Job</h1>

            <p>Discover opportunities and build your future.</p>

            <form className="search-form" onSubmit={handleSearch}>
              <input
                type="text"
                placeholder="Job title or keyword"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <input
                type="text"
                placeholder="Location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />

              <button type="submit">Search Jobs</button>
            </form>
          </section>

          {/* Employer Dashboard */}
          {user?.role === "employer" && token && (
            <section id="employer-dashboard" className="jobs-section">
              <h2>Employer Dashboard - Applications</h2>

              <button
                onClick={fetchApplications}
                disabled={applicationLoading}
              >
                {applicationLoading ? "Refreshing..." : "Refresh Applications"}
              </button>

              {applicationError && (
                <p className="error">{applicationError}</p>
              )}

              {applicationLoading && <p>Loading applications...</p>}

              {!applicationLoading &&
                !applicationError &&
                applications.length === 0 && (
                  <p>No applications received yet.</p>
                )}

              <div className="job-list">
                {applications.map((application) => (
                  <div className="job-card" key={application.id}>
                    <h3>{application.title}</h3>
                    <h4>{application.company}</h4>

                    <p>
                      <strong>Applicant:</strong>{" "}
                      {application.applicant_name}
                    </p>

                    <p>
                      <strong>Email:</strong>{" "}
                      {application.applicant_email}
                    </p>

                    <p>
                      <strong>Application Date:</strong>{" "}
                      {application.applied_at
                        ? new Date(application.applied_at).toLocaleDateString()
                        : "Not available"}
                    </p>

                    <p><strong>Resume Details:</strong></p>
                    <p>{application.resume || "No resume details provided."}</p>

                    <p>
                      <strong>Current Status:</strong>{" "}
                      {application.status}
                    </p>

                    <label>
                      <strong>Update Application Status:</strong>
                    </label>

                    <select
                      value={application.status}
                      disabled={updatingApplication === application.id}
                      onChange={(e) =>
                        handleStatusUpdate(application.id, e.target.value)
                      }
                    >
                      <option value="Pending">Pending</option>
                      <option value="Reviewed">Reviewed</option>
                      <option value="Shortlisted">Shortlisted</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Accepted">Accepted</option>
                    </select>

                    {updatingApplication === application.id && (
                      <p>Updating status...</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Job Seeker Applications */}
          {user?.role === "jobseeker" && token && (
            <section className="jobs-section">
              <h2>My Applications</h2>

              <button onClick={fetchApplications}>
                Refresh My Applications
              </button>

              {applicationLoading && <p>Loading your applications...</p>}

              {!applicationLoading && applications.length === 0 && (
                <p>You have not applied for any jobs yet.</p>
              )}

              <div className="job-list">
                {applications.map((application) => (
                  <div className="job-card" key={application.id}>
                    <h3>{application.title}</h3>
                    <h4>{application.company}</h4>

                    <p>
                      <strong>Status:</strong> {application.status}
                    </p>

                    <p>
                      <strong>Applied On:</strong>{" "}
                      {application.applied_at
                        ? new Date(application.applied_at).toLocaleDateString()
                        : "Not available"}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Job Listings */}
          <section id="jobs" className="jobs-section">
            <h2>Latest Job Openings</h2>

            {loading && <p>Loading jobs...</p>}
            {error && <p className="error">{error}</p>}

            {!loading && !error && jobs.length === 0 && (
              <p>No jobs found. Please try another search.</p>
            )}

            <div className="job-list">
              {jobs.map((job) => (
                <div className="job-card" key={job.id}>
                  <h3>{job.title}</h3>
                  <h4>{job.company}</h4>
                  <p>📍 {job.location}</p>
                  <p>{job.description}</p>

                  <p>
                    <strong>Salary:</strong>{" "}
                    {job.salary || "Not specified"}
                  </p>

                  <button onClick={() => handleApply(job.id)}>
                    Apply Now
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Footer */}
          <footer id="about">
            <p>© 2026 JobPortal. All rights reserved.</p>
          </footer>
        </>
      )}

      {/* LOGIN AND REGISTER SCREEN ONLY */}
      {showAuth && (
        <section className="auth-section">
          <div className="auth-container">
            <h2>{isLogin ? "Login to Your Account" : "Create Account"}</h2>

            <form className="auth-form" onSubmit={handleAuth}>
              {!isLogin && (
                <>
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    required
                  />

                  <select
                    value={form.role}
                    onChange={(e) =>
                      setForm({ ...form, role: e.target.value })
                    }
                  >
                    <option value="jobseeker">Job Seeker</option>
                    <option value="employer">Employer</option>
                  </select>
                </>
              )}

              <input
                type="email"
                placeholder="Email Address"
                value={form.email}
                onChange={(e) =>
                  setForm({ ...form, email: e.target.value })
                }
                required
              />

              <input
                type="password"
                placeholder="Password"
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                required
              />

              <button type="submit">
                {isLogin ? "Login" : "Register"}
              </button>
            </form>

            <p className="auth-switch">
              {isLogin
                ? "Don't have an account?"
                : "Already registered?"}

              <button
                type="button"
                onClick={() => setIsLogin(!isLogin)}
              >
                {isLogin ? "Register" : "Login"}
              </button>
            </p>

            <button
              className="close-button"
              onClick={() => setShowAuth(false)}
            >
              Back to Home
            </button>
          </div>
        </section>
      )}

      {/* EMPLOYER JOB POSTING SCREEN */}
      {showJobForm && user?.role === "employer" && (
        <section className="auth-section">
          <div className="auth-container">
            <h2>Post a New Job</h2>

            <form className="auth-form" onSubmit={handleAddJob}>
              <input
                placeholder="Job Title"
                value={jobForm.title}
                onChange={(e) =>
                  setJobForm({ ...jobForm, title: e.target.value })
                }
                required
              />

              <input
                placeholder="Company Name"
                value={jobForm.company}
                onChange={(e) =>
                  setJobForm({ ...jobForm, company: e.target.value })
                }
                required
              />

              <input
                placeholder="Location"
                value={jobForm.location}
                onChange={(e) =>
                  setJobForm({ ...jobForm, location: e.target.value })
                }
                required
              />

              <textarea
                placeholder="Job Description"
                value={jobForm.description}
                onChange={(e) =>
                  setJobForm({ ...jobForm, description: e.target.value })
                }
                required
              />

              <select
                value={jobForm.job_type}
                onChange={(e) =>
                  setJobForm({ ...jobForm, job_type: e.target.value })
                }
              >
                <option>Full Time</option>
                <option>Part Time</option>
                <option>Internship</option>
                <option>Contract</option>
              </select>

              <input
                placeholder="Salary"
                value={jobForm.salary}
                onChange={(e) =>
                  setJobForm({ ...jobForm, salary: e.target.value })
                }
              />

              <button type="submit">Publish Job</button>
            </form>

            <button
              className="close-button"
              onClick={() => setShowJobForm(false)}
            >
              Cancel
            </button>
          </div>
        </section>
      )}

    </div>
  );
}

export default App;