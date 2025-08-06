import React, { useEffect, useState } from "react";
import { LuPlus } from "react-icons/lu";
import CustomLineChart from "../Charts/CustomLineChart";
import CustomBarChart from "../charts/CustomBarChart";
import { prepareIncomeBarChartData } from "../../utils/helper";

const IncomeOverview = ({ transactions, onAddIncome }) => {

  console.log("Income transactions for chart:", transactions);

  const [chartData, setChartData] = useState([])

  useEffect(() => {
     const result = prepareIncomeBarChartData(transactions);
     setChartData(result);
  
      return () => {};
    }, [transactions]);

  const hasValidDate = chartData.some(d => d.month && d.month !== 'Invalid date');

  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <div className="">
          <h5 className="text-lg">Income Overview</h5>
          <p className="text-xs text-gray-400 mt-0.5">
            Track your earnings over time and analyze your income trends.
          </p>
        </div>

        <button className="add-btn" onClick={onAddIncome}>
          <LuPlus className="text-lg" />
          Add Income
        </button>
      </div>

      <div className="mt-10">
        {hasValidDate ? (
          <CustomBarChart data={chartData} />
        ) : (
          <div className="text-center text-gray-400 py-8">No valid income data to display.</div>
        )}
      </div>
    </div>
  );
};

export default IncomeOverview;
