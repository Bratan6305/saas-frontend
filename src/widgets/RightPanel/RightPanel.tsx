"use client";

export const RightPanel = () => {
  const handleLogout = async () => {
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // logout proceeds even if server is unreachable
    }
    localStorage.removeItem("user");
    window.location.replace("/login");
  };

  return (
    <div className="w-[300px] bg-[#1a1a1a] text-white p-4 flex flex-col gap-4">
      <div className="text-sm text-[#888]">Contact info</div>

      <button
        onClick={handleLogout}
        className="bg-red-500 px-4 py-2 rounded text-white text-sm w-full"
      >
        Logout
      </button>
    </div>
  );
};
