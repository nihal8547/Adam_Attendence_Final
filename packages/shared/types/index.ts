export interface DashboardSummary{users:number;jobs:number;attendance:number}
export interface AttendanceSession{userId:string;punchIn?:string;punchOut?:string;latitude?:number;longitude?:number}
export interface JobSummary{id:string;title:string;status:string;priority:string}
