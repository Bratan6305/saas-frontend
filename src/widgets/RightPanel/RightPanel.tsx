export const RightPanel = () => {
  return (
    <div className="w-[300px] bg-[#1a1a1a] text-white p-4">
      Right Panel

      <button
        onClick={() => {
        localStorage.removeItem("user");
        window.location.reload();
     }}
    className="bg-red-500 px-4 py-2 rounded text-white"
        >
    Logout
    </button>
    </div>
  );
};