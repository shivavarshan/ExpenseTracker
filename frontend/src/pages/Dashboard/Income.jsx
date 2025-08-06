import React, { useEffect, useState, useContext, useMemo } from "react";
import DashboardLayout from "../../components/Layouts/DashboardLayout";

import { useNavigate } from "react-router-dom";
import { useUserAuth } from "../../hooks/useUserAuth";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import IncomeOverview from "../../components/Income/IncomeOverview";
import IncomeList from "../../components/Income/IncomeList";
import AddIncomeModal from "../../components/Income/AddIncomeForm";
import Modal from "../../components/Modal";
import AddIncomeForm from "../../components/Income/AddIncomeForm";
import toast from "react-hot-toast";
import DeleteAlert from "../../components/DeleteAlert";
import { UPITransactionsContext } from "../../context/UPITransactionsContext";

const Income = () => {
  useUserAuth();
  const { creditTransactions } = useContext(UPITransactionsContext);
  const [manualIncomes, setManualIncomes] = useState([]);

  // Fetch manual incomes from backend
  useEffect(() => {
    const fetchManualIncomes = async () => {
      try {
        const response = await axiosInstance.get(API_PATHS.INCOME.GET_ALL_INCOME);
        setManualIncomes(response.data || []);
      } catch (error) {
        setManualIncomes([]);
      }
    };
    fetchManualIncomes();
  }, []);

  // Merge UPI and manual incomes
  const allIncomes = useMemo(() => [...creditTransactions, ...manualIncomes], [creditTransactions, manualIncomes]);

  const [openAddIncomeModal, setOpenAddIncomeModal] = useState(false);
  const [openDeleteAlert, setOpenDeleteAlert] = useState({
    show: false,
    data: null,
  });

  // Handle Add Income
  const handleAddIncome = async (income) => {
    const { source, amount, date, icon } = income;

    // Validation Checks
    if (!source.trim()) {
      toast.error("Source is required.");
      return;
    }

    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      toast.error("Amount should be a valid number greater than 0.");
      return;
    }

    if (!date) {
      toast.error("Date is required.");
      return;
    }

    try {
      const response = await axiosInstance.post(API_PATHS.INCOME.ADD_INCOME, {
        source,
        amount,
        date,
        icon,
      });
      setManualIncomes(prev => [...prev, response.data]); // Add new income to state
      setOpenAddIncomeModal(false);
      toast.success("Income added successfully");
    } catch (error) {
      console.error(
        "Error adding income:",
        error.response?.data?.message || error.message
      );
    }
  };

  // Delete Income
  const deleteIncome = async (id) => {
    try {
      await axiosInstance.delete(API_PATHS.INCOME.DELETE_INCOME(id));
      setManualIncomes(prev => prev.filter(i => i._id !== id)); // Remove from state immediately
      setOpenDeleteAlert({ show: false, data: null });
      toast.success("Income details deleted successfully");
    } catch (error) {
      console.error(
        "Error deleting income:",
        error.response?.data?.message || error.message
      );
    }
  };

  // handle download income details
  const handleDownloadIncomeDetails = async () => {
    try {
      const response = await axiosInstance.get(
        API_PATHS.INCOME.DOWNLOAD_INCOME,
        {
          responseType: "blob", 
        }
      );

      // Create a URL for the blob
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "income_details.xlsx"); 
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url); 
    } catch (error) {
      console.error("Error downloading income details:", error);
      toast.error("Failed to download income details. Please try again.");
    }
  };

  useEffect(() => {
    // fetchIncomeDetails(); // This line is removed as per the edit hint
    // Listen for UPI data updates
    const handleUpiUpdate = () => {
      // fetchIncomeDetails(); // This line is removed as per the edit hint
    };
    window.addEventListener('upi-data-updated', handleUpiUpdate);
    return () => {
      window.removeEventListener('upi-data-updated', handleUpiUpdate);
    };
  }, []);

  return (
    <DashboardLayout activeMenu="Income">
      <div className="my-5 mx-auto">
        <div className="grid grid-cols-1 gap-6">
          <div className="">
            <IncomeOverview
              transactions={allIncomes}
              onAddIncome={() => setOpenAddIncomeModal(true)}
            />
          </div>

          <IncomeList
            transactions={allIncomes}
            onDelete={(id) => {
              // Only allow delete for manual incomes
              const isManual = manualIncomes.some(i => i._id === id);
              if (isManual) setOpenDeleteAlert({ show: true, data: id });
              else toast.error("UPI transactions cannot be deleted");
            }}
            onDownload={handleDownloadIncomeDetails}
          />

          <Modal
            isOpen={openAddIncomeModal}
            onClose={() => setOpenAddIncomeModal(false)}
            title="Add Income"
            context="income"
          >
            <AddIncomeForm onAddIncome={handleAddIncome} />
          </Modal>

          <Modal
            isOpen={openDeleteAlert.show}
            onClose={() => setOpenDeleteAlert({ show: false, data: null })}
            title="Delete Income"
            context="income"
          >
            <DeleteAlert
              content="Are you sure you want to delete this income detail?"
              onDelete={() => deleteIncome(openDeleteAlert.data)}
            />
          </Modal>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Income;
