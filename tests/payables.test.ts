import test from "node:test";import assert from "node:assert/strict";import {saveVendor,invoiceSave,recordPayment,checkPayment,requestChange,readBook,vendorStatus,today,saveBank} from "../src/services/payables";import {blankProfile,vendorOutflow} from "../src/services/vendor-store";import {invoiceRow,ledger,buckets,type InvoiceInput,type PaymentInput} from "../src/features/payables/model";import {verifyInput} from "../src/services/expenditures";import {accountBook} from "../src/services/collections";import {records} from "../src/services/workspace";
test("Supplier posting, dated schedules and opening balances reconcile independently from direct expenses",()=>{
 const b=readBook();const rows=b.invoices.map(i=>invoiceRow(b,i,today()));assert.equal(rows.reduce((n,i)=>n+i.balance,0),buckets.reduce((n,k)=>n+rows.filter(i=>i.bucket===k).reduce((s,i)=>s+i.balance,0),0));assert.equal(rows.find(i=>i.state==="Draft")?.balance,0);
 const statement=ledger(b,"VEN-001","2026-10-15",today());assert.ok(statement.opening>0);assert.equal(statement.closing,statement.opening-1250000);
});
test("Allocations, reserved cheques, lifecycle locks, credits, duplicates and idempotency",()=>{
 const v=saveVendor({...blankProfile,name:"QA supplier",category:"Utilities"});const day=today(),src:InvoiceInput={vendor:v.id,number:"QA-101",date:day,due:"",category:v.category,description:"Cleaning supplies",total:200000,items:[],reference:"",notes:""};
 const balance=()=>accountBook(records("2026–27")).find(a=>a.id==="federal")!.expected,start=balance();
 const first=invoiceSave(src,"Draft",crypto.randomUUID()),find=(id:string)=>readBook().invoices.find(x=>x.id===id)!;invoiceSave(src,"Posted",crypto.randomUUID(),find(first));
 const second=invoiceSave({...src,total:300000,number:"QA-102"},"Posted",crypto.randomUUID());assert.equal(balance(),start);
 assert.throws(()=>invoiceSave(src,"Posted",crypto.randomUUID()),/matching/);
 assert.throws(()=>verifyInput({vendor:v.name,invoice:src.number,date:day,amount:"1",method:"Cash",account:"cash",category:"cat-3",description:"Duplicate",reference:"",chequeDate:"",notes:"",intent:"Payment made"}),/already exists/);
 const p:PaymentInput={vendor:v.id,amount:250000,date:day,method:"Bank Transfer",account:"federal",reference:"PAY-QA",chequeDate:"",notes:"",allocations:[{invoice:first,amount:100000,version:find(first).version},{invoice:second,amount:150000,version:find(second).version}]};
 assert.throws(()=>checkPayment({...p,amount:1}),/Allocate/);assert.throws(()=>checkPayment({...p,date:"2026-10-30"}),/date/);
 const key=crypto.randomUUID(),ref=recordPayment(p,key);assert.equal(recordPayment(p,key),ref);assert.throws(()=>recordPayment({...p,notes:"changed"},key),/already used/);assert.equal(balance(),start-p.amount);
 const row=()=>invoiceRow(readBook(),find(first),day);assert.equal(row().balance,100000);assert.equal(row().payStatus,"Partially Paid");
 requestChange(first,"Supplier credit note",20000,"CREDIT-QA",day,"Returned supplies","","");assert.equal(row().balance,100000);assert.equal(balance(),start-p.amount);
 requestChange(ref,"Financial correction",0,"",day,"Wrong reference","Correct reference","Bank statement confirms the amount.");assert.equal(balance(),start-p.amount);
 saveBank(v.id,v.version,"Bank Transfer",{holder:"QA supplier",bank:"Demo bank",account:"1234567890",ifsc:"ABCD0123456"});const updated=readBook().vendors.find(x=>x.id===v.id)!;assert.equal(updated.last4,"7890");vendorStatus(v.id,updated.version,"Contract ended");assert.throws(()=>invoiceSave({...src,number:"QA-3"},"Posted",crypto.randomUUID()),/active/);
 const cheque={...p,amount:40000,method:"Cheque" as const,reference:"005601",chequeDate:day,allocations:[{invoice:first,amount:40000,version:row().version}]};recordPayment(cheque,crypto.randomUUID());assert.equal(row().available,60000);assert.equal(row().balance,100000);assert.equal(balance(),start-p.amount);assert.throws(()=>checkPayment({...cheque,amount:90000,allocations:[{invoice:first,amount:90000,version:row().version}]}),/eligible/);
 assert.equal(vendorOutflow("federal"),p.amount);assert.equal(ledger(readBook(),v.id).closing,250000);
});
