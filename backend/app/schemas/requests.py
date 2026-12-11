"""
CommerceIQ - Pydantic Request & Response Schemas
"""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=4, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class SelectDatasetRequest(BaseModel):
    filename: str
    horizon_days: int = Field(default=90, ge=30, le=365)


class MappingRequest(BaseModel):
    column_mapping: Dict[str, str]


class SaveConfigRequest(BaseModel):
    config_name: str = Field(..., min_length=2, max_length=80)
    column_mapping: Dict[str, str]
    cleaning_options: Dict[str, Any]
    horizon_days: int = Field(default=90, ge=30, le=365)


class CleanRequest(BaseModel):
    remove_exact_duplicates: bool = True
    drop_missing_customer_id: bool = True
    drop_invalid_dates: bool = True
    separate_cancellations: bool = True
    remove_invalid_qty_price: bool = True


class TrainRequest(BaseModel):
    horizon_days: int = Field(default=90, ge=30, le=365)


class PredictCustomerRequest(BaseModel):
    customer_id: str
    model_name: Optional[str] = None


class IdentityReviewRequest(BaseModel):
    match_id: str
    status: str = Field(..., pattern="^(pending|approved|rejected)$")
    notes: str = ""


class DiscountOptimizeRequest(BaseModel):
    total_budget: float = Field(default=5000.0, ge=0.0)
    max_discount_pct: float = Field(default=25.0, ge=0.0, le=80.0)
    min_purchase_amount: Optional[float] = Field(default=0.0, ge=0.0)
    discount_options: List[float] = Field(default_factory=lambda: [5.0, 10.0, 15.0, 20.0])
    assumed_margin_pct: Optional[float] = Field(default=35.0, ge=0.0, le=95.0)
    assumed_uplift_pct: Optional[float] = Field(default=None, ge=0.0, le=200.0)
    max_discount_per_customer: Optional[float] = Field(default=None, ge=0.0)
    target_segments: List[str] = Field(default_factory=lambda: ["ALL"])
    target_customer_ids: List[str] = Field(default_factory=list)
