import React, { useEffect, useState, useContext } from "react";
import DashboardLayout from "../../components/Layouts/DashboardLayout";

import { LuHandCoins, LuWalletMinimal } from "react-icons/lu";
import { IoMdCard } from "react-icons/io";

import { useNavigate } from "react-router-dom";
import InfoCard from "../../components/cards/InfoCard";
import { useUserAuth } from "../../hooks/useUserAuth";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import { addThousandsSeparator } from "../../utils/helper";
import FinanceOverview from "../../components/Dashboard/FinanceOverview";
import ExpenseTransactions from "../../components/Dashboard/ExpenseTransactions";
import Last30DaysExpenses from "../../components/Dashboard/Last30DaysExpenses";
import RecentIncome from "../../components/Dashboard/RecentIncome";
import RecentIncomeWithChart from "../../components/Dashboard/RecentIncomeWithChart";
import { UPITransactionsContext } from "../../context/UPITransactionsContext";

const Home = () => {
  useUserAuth();
  const { creditTransactions, debitTransactions } = useContext(UPITransactionsContext);
  const [manualIncomes, setManualIncomes] = useState([]);
  const [manualExpenses, setManualExpenses] = useState([]);

  useEffect(() => {
    const fetchManuals = async () => {
      try {
        const incomeRes = await axiosInstance.get(API_PATHS.INCOME.GET_ALL_INCOME);
        setManualIncomes(incomeRes.data || []);
      } catch { setManualIncomes([]); }
      try {
        const expenseRes = await axiosInstance.get(API_PATHS.EXPENSE.GET_ALL_EXPENSE);
        setManualExpenses(expenseRes.data || []);
      } catch { setManualExpenses([]); }
    };
    fetchManuals();
  }, []);

  const allIncomes = [...creditTransactions, ...manualIncomes];
  const allExpenses = [...debitTransactions, ...manualExpenses];
  const totalIncome = allIncomes.reduce((a, t) => a + (t.amount || 0), 0);
  const totalExpense = allExpenses.reduce((a, t) => a + (t.amount || 0), 0);
  const totalBalance = totalIncome - totalExpense;

  const navigate = useNavigate();

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchDashboardData = async () => {
    if (loading) return;

    setLoading(true);

    try {
      const response = await axiosInstance.get(
        `${API_PATHS.DASHBOARD.GET_DATA}`
      );

      if (response.data) {
        setDashboardData(response.data);
      }
    } catch (error) {
      console.log("Something went wrong. Please try again.", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();

    return () => {};
  }, []);

  const formatCurrency = (value) => `₹${addThousandsSeparator(Number(value).toFixed(2))}`;

  return (
    <DashboardLayout activeMenu="Dashboard">
      <div className="my-5 mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <InfoCard
            icon={<IoMdCard />}
            label="Total Balance"
            value={formatCurrency(totalBalance)}
            color="bg-primary"
          />

          <InfoCard
            icon={<LuWalletMinimal />}
            label="Total Income"
            value={formatCurrency(totalIncome)}
            color="bg-orange-500"
          />

          <InfoCard
            icon={<LuHandCoins />}
            label="Total Expenses"
            value={formatCurrency(totalExpense)}
            color="bg-red-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
          {/* FinanceOverview can use the merged totals */}
          <FinanceOverview
            totalBalance={totalBalance}
            totalIncome={totalIncome}
            totalExpense={totalExpense}
          />

          {/* Show recent expenses (last 5) from allExpenses */}
          <ExpenseTransactions
            transactions={allExpenses.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5)}
            onSeeMore={() => navigate("/expense")}
          />

          {/* Last 30 days expenses for chart */}
          <Last30DaysExpenses
            data={allExpenses.filter(e => e.date && new Date(e.date) >= new Date(Date.now() - 30*24*60*60*1000))}
          />

          {/* Recent income with chart (last 4) from allIncomes */}
          <RecentIncomeWithChart
            data={allIncomes.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 4)}
            totalIncome={totalIncome}
          />

          {/* Recent income list (last 10) from allIncomes */}
          <RecentIncome
            transactions={allIncomes.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 10)}
            onSeeMore={() => navigate("/income")}
          />
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Home;
