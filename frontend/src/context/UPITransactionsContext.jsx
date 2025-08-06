// This context is the single source of truth for all parsed UPI transactions.
// It is used for live updates in Income and Expense pages after PDF upload.
import React, { createContext, useState, useEffect } from "react";

export const UPITransactionsContext = createContext();

export const UPITransactionsProvider = ({ children }) => {
  const [upiTransactions, setUpiTransactions] = useState([]);

  // On mount, load from localStorage if available
  useEffect(() => {
    const saved = localStorage.getItem("upiTransactions");
    if (saved) {
      setUpiTransactions(JSON.parse(saved));
    }
  }, []);

  // Add manual income
  const addIncome = (income) => {
    if (!income || typeof income !== 'object') return;
    setUpiTransactions((prev) => [
      ...prev,
      {
        ...income,
        type: "Credit",
        _id: Date.now() + Math.random(),
      },
    ]);
  };

  // Add manual expense
  const addExpense = (expense) => {
    if (!expense || typeof expense !== 'object') return;
    setUpiTransactions((prev) => [
      ...prev,
      {
        ...expense,
        type: "Debit",
        _id: Date.now() + Math.random(),
      },
    ]);
  };

  // Clear all transactions
  const clearTransactions = () => setUpiTransactions([]);

  const creditTransactions = upiTransactions.filter(t => t.type === "Credit");
  const debitTransactions = upiTransactions.filter(t => t.type === "Debit");

  return (
    <UPITransactionsContext.Provider value={{
      upiTransactions,
      setUpiTransactions,
      creditTransactions,
      debitTransactions,
      addIncome,
      addExpense,
      clearTransactions,
    }}>
      {children}
    </UPITransactionsContext.Provider>
  );
}; 