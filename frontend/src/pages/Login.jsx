import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../config/api";

function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const navigate = useNavigate();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    const data = await res.json();

    if (res.ok) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      localStorage.setItem("token", data.token);
      localStorage.setItem(
        "user",
        JSON.stringify({
          id: data.user?.id || data.user?._id,
          name: data.user?.name || "John Doe",
          email: data.user?.email || form.email,
          isOwner: Boolean(data.user?.isOwner),
        })
      );
      navigate("/dashboard");
    } else {
      alert(data.msg);
    }
  };

  return (
    <div className="flex items-center justify-center h-screen bg-gray-100">
      <form onSubmit={handleSubmit} className="bg-white p-8 rounded shadow-md w-96">
        <h2 className="text-2xl font-bold mb-6">Login</h2>
        <input name="email" placeholder="Email" type="email" className="w-full p-2 border mb-4" onChange={handleChange} />
        <input name="password" placeholder="Password" type="password" className="w-full p-2 border mb-4" onChange={handleChange} />
        <button type="submit" className="w-full bg-green-500 text-white py-2 rounded">Login</button>
      </form>
    </div>
  );
}

export default Login;
