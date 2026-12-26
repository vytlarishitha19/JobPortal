import axios from "axios";

const API = axios.create({
  baseURL: "https://jobportal-backend-c2kr.onrender.com/api",
});

export default API;