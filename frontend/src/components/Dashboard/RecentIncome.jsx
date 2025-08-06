import React from "react";
import { LuArrowRight } from "react-icons/lu";
import TransactionInfoCard from "../Cards/TransactionInfoCard";
import moment from "moment";

const RecentIncome = ({transactions, onSeeMore}) => {
  return (
    <div className="card">
      <div className="flex items-center justify-between ">
        <h5 className="text-lg">Income</h5>

        <button className="card-btn" onClick={onSeeMore}>
          See All <LuArrowRight className="text-base" />
        </button>
      </div>

      <div className="mt-6">
        {transactions?.slice(0,5)?.map((item) => {
          let dateStr = '';
          if (item.date && moment(item.date).isValid() && item.date !== 'Invalid date') {
            dateStr = moment(item.date).format("Do MMM YYYY");
          } else {
            dateStr = 'UPI';
          }
          return (
            <TransactionInfoCard
              key={item._id}
              title={item.source}
              icon={item.icon}
              date={dateStr}
              amount={item.amount}
              type="income"
              hideDeleteBtn
            />
          );
        })}
      </div>
    </div>
  );
};

export default RecentIncome;
