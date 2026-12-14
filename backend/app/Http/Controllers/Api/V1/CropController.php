<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Crop;

class CropController extends Controller
{
    public function index()
    {
        return response()->json([
            'success' => true,
            'data' => Crop::orderBy('id')->get(),
        ]);
    }
}
