import React from "react";
export const Badge = ({ children, tone = "neutral" }) => (
    <span className={[
        "inline-block text-xs px-2 py-0.5 rounded-full border",
        tone === "neutral" && "bg-gray-100 border-gray-300 text-gray-800",
        tone === "success" && "bg-green-100 border-green-300 text-green-800",
        tone === "warning" && "bg-yellow-100 border-yellow-300 text-yellow-900",
        tone === "danger" && "bg-red-100 border-red-300 text-red-800",
    ].filter(Boolean).join(" ")}>{children}</span>
);

export const Card = ({ title, right, children }) => (
    <div className="bg-white rounded-2xl shadow p-4 md:p-6">
        <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg md:text-xl font-semibold">{title}</h2>
            {right}
        </div>
        {children}
    </div>
);

export const Button = ({ children, variant = "default", className = "", ...props }) => (
    <button
        className={[
            "px-3 py-2 rounded-lg border shadow-sm transition",
            variant === "default" && "bg-white hover:bg-gray-50",
            variant === "primary" && "bg-blue-600 text-white hover:opacity-90",
            variant === "danger" && "bg-red-600 text-white hover:opacity-90",
            className
        ].join(" ")}
        {...props}
    >{children}</button>
);