import { LeaveTypeRepository } from "./leaveType.repository.js";

const leaveTypeRepository = new LeaveTypeRepository();

export const createLeaveTypeService = async(data, userId) => {
    const newLeaveType = await leaveTypeRepository.saveLeaveType

}