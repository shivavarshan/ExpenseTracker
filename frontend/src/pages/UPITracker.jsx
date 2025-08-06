// Full corrected UPITracker component with clean transaction table
import React, { useState, useContext, useMemo, useEffect } from "react";
import axiosInstance from "../utils/axiosInstance";
import { API_PATHS } from "../utils/apiPaths";
import { Helmet } from "react-helmet-async";
import toast from 'react-hot-toast';
import DashboardLayout from "../components/Layouts/DashboardLayout";
import { UPITransactionsContext } from "../context/UPITransactionsContext";
import { useUserAuth } from "../hooks/useUserAuth";
import { FiUploadCloud } from 'react-icons/fi';
import { UserContext } from "../context/UserContext";

export default function UPITracker() {
  useUserAuth();
  const { user } = useContext(UserContext);
  const [parsedTransactions, setParsedTransactions] = useState([]);
  const [summary, setSummary] = useState({ creditCount: 0, debitCount: 0, creditAmount: 0, debitAmount: 0 });
  const [sortConfig, setSortConfig] = useState({ key: null, direction: null });
  const { setUpiTransactions } = useContext(UPITransactionsContext);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [clearing, setClearing] = useState(false);

  // Only show table after successful upload
  const [showTable, setShowTable] = useState(false);
  // Filtering state
  const [filter, setFilter] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [filterAccount, setFilterAccount] = useState("All");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");

  // Unique accounts for dropdown
  const accountOptions = useMemo(() => {
    const set = new Set(parsedTransactions.map(t => t.account).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [parsedTransactions]);

  // Load from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("upiTransactions");
    if (saved) {
      const txns = JSON.parse(saved);
      setParsedTransactions(txns);
      setUpiTransactions(txns);
      setShowTable(txns.length > 0);
      // Calculate summary
      const creditTxns = txns.filter(t => t.type === "Credit");
      const debitTxns = txns.filter(t => t.type === "Debit");
      setSummary({
        creditCount: creditTxns.length,
        debitCount: debitTxns.length,
        creditAmount: creditTxns.reduce((a, t) => a + (t.amount || 0), 0),
        debitAmount: debitTxns.reduce((a, t) => a + (t.amount || 0), 0)
      });
    }
  }, []);

  // File upload handler
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setParsedTransactions([]);
      setSummary({ creditCount: 0, debitCount: 0, creditAmount: 0, debitAmount: 0 });
      setUpiTransactions([]);
      setShowTable(false);
      setError("");
    }
  };

  const handleRemoveFile = () => {
    setFile(null);
    setParsedTransactions([]);
    setSummary({ creditCount: 0, debitCount: 0, creditAmount: 0, debitAmount: 0 });
    setUpiTransactions([]);
    setShowTable(false);
    setError("");
  };

  // Upload and parse
  const handleUpload = async () => {
    if (!file) {
      setError("Please select a PDF file.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      console.log("Uploading file...");
      const formData = new FormData();
      formData.append("statement", file);
      const response = await axiosInstance.post(API_PATHS.UPI.ANALYZE, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      console.log("API response:", response.data);
      const data = response.data;
      let transactions = Array.isArray(data.transactions) ? data.transactions : [];
      // Robustly get userId
      const userId = user?.id || user?._id || localStorage.getItem("userId");
      console.log("user:", user);
      console.log("userId for save:", userId);
      if (!userId) {
        setError("User not logged in. Please log in again.");
        setUploading(false);
        return;
      }
      // Save to backend for persistence (await and check for error)
      try {
        await axiosInstance.post("/api/v1/upi/saveTransactions", {
          userId,
          transactions
        });
      } catch (saveErr) {
        setError("Failed to save transactions to backend. Please try again.");
        setUploading(false);
        return;
      }
      setParsedTransactions(transactions);
      setUpiTransactions(transactions);
      setShowTable(transactions.length > 0);
      // Save to localStorage for persistence across reloads
      localStorage.setItem("upiTransactions", JSON.stringify(transactions));
      // Calculate summary
      const creditTxns = transactions.filter(t => t.type === "Credit");
      const debitTxns = transactions.filter(t => t.type === "Debit");
      setSummary({
        creditCount: creditTxns.length,
        debitCount: debitTxns.length,
        creditAmount: creditTxns.reduce((a, t) => a + (t.amount || 0), 0),
        debitAmount: debitTxns.reduce((a, t) => a + (t.amount || 0), 0)
      });
      if (transactions.length === 0) {
        setError(data.message || "No UPI transactions found in the PDF.");
      }
    } catch (err) {
      setError("Failed to analyze PDF. Please upload a valid UPI statement.");
      // Do not clear the table here
    } finally {
      setUploading(false);
    }
  };

  // Sorting logic
  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    } else if (sortConfig.key === key && sortConfig.direction === 'desc') {
      direction = null;
      setSortConfig({ key: null, direction: null });
      return;
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (columnKey) => {
    if (sortConfig.key !== columnKey) return '⬍';
    return sortConfig.direction === 'asc' ? '⬆️' : '⬇️';
  };

  const getSortedTransactions = (transactions) => {
    if (!sortConfig.key || !sortConfig.direction) return transactions;
    return [...transactions].sort((a, b) => {
      let aValue = a[sortConfig.key];
      let bValue = b[sortConfig.key];
      if (sortConfig.key === "amount") {
        aValue = Number(aValue) || 0;
        bValue = Number(bValue) || 0;
      } else if (sortConfig.key === "date") {
        aValue = new Date(aValue);
        bValue = new Date(bValue);
      } else {
        aValue = (aValue || '').toString().toLowerCase();
        bValue = (bValue || '').toString().toLowerCase();
      }
      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  };

  // Filtering logic
  const getFilteredTransactions = (transactions) => {
    return transactions.filter(t => {
      // Remove non-transaction rows
      // (If you want to keep this, you can check another field, or just skip this check)
      // Text search
      const f = filter.trim().toLowerCase();
      if (f && !(
        (t.upiId && t.upiId.toLowerCase().includes(f)) ||
        (t.account && t.account.toLowerCase().includes(f))
      )) return false;
      // Type filter
      if (filterType !== "All" && t.type !== filterType) return false;
      // Account filter
      if (filterAccount !== "All" && t.account !== filterAccount) return false;
      // Min amount
      if (minAmount && (!t.amount || t.amount < parseFloat(minAmount))) return false;
      // Max amount
      if (maxAmount && (!t.amount || t.amount > parseFloat(maxAmount))) return false;
      return true;
    });
  };

  // Clear all transactions for user
  const handleClearTransactions = async () => {
    setClearing(true);
    setError("");
    try {
      await axiosInstance.delete("/api/v1/upi/clearTransactions", {
        data: { userId: user?.id || user?._id || localStorage.getItem("userId") }
      });
      setParsedTransactions([]);
      setSummary({ creditCount: 0, debitCount: 0, creditAmount: 0, debitAmount: 0 });
      setUpiTransactions([]);
      setShowTable(false);
      setFile(null);
      localStorage.removeItem("upiTransactions");
    } catch (err) {
      setError("Failed to clear transactions. Please try again.");
    } finally {
      setClearing(false);
    }
  };

  // Table columns
  const columns = [
    { key: "upiId", label: "UPI ID" },
    { key: "type", label: "Type" },
    { key: "amount", label: "Amount" },
    { key: "account", label: "Account" }
  ];

  return (
    <DashboardLayout activeMenu="UPI Tracker">
      <Helmet>
        <title>UPI Tracker | Expense Tracker</title>
      </Helmet>
      <div className="max-w-7xl mx-auto p-4 sm:p-8">
        <h2 className="text-2xl font-bold text-primary mb-6">UPI Transaction Table</h2>
        {/* File Upload Section */}
        {!showTable && (
          <div className="mb-8 flex flex-col items-center w-full">
            <label
              htmlFor="upi-file-upload"
              className={`w-full max-w-xl flex flex-col items-center justify-center border-2 border-dashed border-primary/40 rounded-2xl p-8 cursor-pointer transition hover:border-primary/80 bg-gradient-to-br from-purple-50 to-white shadow-sm ${uploading ? 'opacity-60 pointer-events-none' : ''}`}
              style={{ minHeight: '220px' }}
            >
              <FiUploadCloud className="text-5xl text-primary mb-4" />
              <span className="text-lg font-semibold text-primary mb-1">Upload UPI Statement</span>
              <span className="text-gray-500 text-sm mb-2">Drag and drop your PDF file here, or click to browse</span>
              <span className="text-xs text-gray-400">PDF files only</span>
              <input
                id="upi-file-upload"
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
            {file && (
              <div className="mt-4 w-full max-w-xl flex items-center justify-between bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className="text-blue-700 text-lg">📄</span>
                  <span className="text-sm text-blue-900 font-medium truncate max-w-xs">{file.name}</span>
                  <span className="text-xs text-gray-500 ml-2">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="ml-4 px-2 py-1 text-xs bg-red-100 text-red-600 rounded hover:bg-red-200"
                  disabled={uploading}
                >
                  Remove
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleUpload}
              disabled={!file || uploading}
              className={`mt-6 w-full max-w-xs px-6 py-3 rounded-xl text-lg font-semibold shadow transition text-white ${file && !uploading ? 'bg-primary hover:bg-purple-700' : 'bg-gray-400 cursor-not-allowed'}`}
            >
              {uploading ? <span className="animate-spin mr-2"></span> : null}
              {uploading ? "Uploading..." : "Upload & Analyze"}
            </button>
          </div>
        )}
        {/* Error Message */}
        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded border border-red-200">{error}</div>
        )}
        {/* Summary Stats */}
        {showTable && (
          <div className="mb-6 grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
              <p className="text-sm text-green-700">Total Credits</p>
              <p className="text-xl font-semibold text-green-800">{summary.creditCount}</p>
              <p className="text-md font-semibold text-green-800">₹{summary.creditAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
              <p className="text-sm text-red-700">Total Debits</p>
              <p className="text-xl font-semibold text-red-800">{summary.debitCount}</p>
              <p className="text-md font-semibold text-red-800">₹{summary.debitAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl col-span-2">
              <p className="text-sm text-purple-700">Net Balance</p>
              <p className={`text-xl font-semibold ${summary.creditAmount-summary.debitAmount >= 0 ? 'text-green-800' : 'text-red-800'}`}>{summary.creditAmount-summary.debitAmount >= 0 ? '+' : ''}₹{(summary.creditAmount-summary.debitAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        )}
        {/* Delete/Clear Transactions Button */}
        {showTable && (
          <div className="mb-4 flex justify-end">
            <button
              onClick={handleClearTransactions}
              disabled={clearing}
              className="px-4 py-2 rounded-lg bg-red-500 text-white font-semibold shadow hover:bg-red-600 transition disabled:opacity-60"
            >
              {clearing ? <span className="animate-spin mr-2">🔄</span> : null}
              Clear Transactions
            </button>
          </div>
        )}
        {/* Filter Bar */}
        {showTable && (
          <div className="mb-6 flex flex-col md:flex-row md:items-end gap-4 bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <input
              type="text"
              placeholder="Search UPI ID or account..."
              value={filter}
              onChange={e => setFilter(e.target.value)}
              className="w-full md:w-64 px-4 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex flex-row gap-2 w-full md:w-auto">
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary bg-white"
              >
                <option value="All">All Types</option>
                <option value="Credit">Credit</option>
                <option value="Debit">Debit</option>
              </select>
              <select
                value={filterAccount}
                onChange={e => setFilterAccount(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary bg-white"
              >
                {accountOptions.map(acc => (
                  <option key={acc} value={acc}>{acc}</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                placeholder="Min ₹"
                value={minAmount}
                onChange={e => setMinAmount(e.target.value)}
                className="w-20 px-2 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <input
                type="number"
                min="0"
                placeholder="Max ₹"
                value={maxAmount}
                onChange={e => setMaxAmount(e.target.value)}
                className="w-20 px-2 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
        )}
        {/* Table UI with sorting and responsive design */}
        {showTable && parsedTransactions.length > 0 && (
          <div className="overflow-x-auto bg-white border border-gray-200 rounded-2xl shadow max-w-full">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className="px-6 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wider cursor-pointer select-none align-middle whitespace-nowrap bg-gray-50"
                      onClick={() => handleSort(col.key)}
                    >
                      {col.label} {getSortIcon(col.key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {getSortedTransactions(getFilteredTransactions(parsedTransactions)).map((txn, idx) => (
                  <tr
                    key={txn.id || idx}
                    className={
                      `${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} ` +
                      (txn.type === 'Credit' ? 'hover:bg-green-50' : txn.type === 'Debit' ? 'hover:bg-red-50' : 'hover:bg-gray-100')
                    }
                  >
                    <td className="px-6 py-3 align-middle whitespace-nowrap">{txn.upiId}</td>
                    <td className="px-6 py-3 align-middle whitespace-nowrap">{txn.type}</td>
                    <td className={`px-6 py-3 align-middle whitespace-nowrap font-semibold ${txn.type === 'Credit' ? 'text-green-600' : txn.type === 'Debit' ? 'text-red-600' : 'text-gray-700'}`}>₹{(txn.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    <td className="px-6 py-3 align-middle whitespace-nowrap">{txn.account}</td>
                  </tr>
                ))}
                {getFilteredTransactions(parsedTransactions).length === 0 && (
                  <tr>
                    <td colSpan={columns.length} className="px-4 py-8 text-center text-gray-400">
                      No transactions to display.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}


